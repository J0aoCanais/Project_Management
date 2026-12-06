// Regras de validação e limites de obras e orçamentos.
// Usados tanto nos formulários de cliente como no servidor simulado (422).

import { daysBetween, formatIsoDate, formatPercent, isValidIsoDate } from "./format";

export const WORK_TEXT_LIMITS = {
  name: 80,
  notes: 500,
  categoryName: 80,
  contractorName: 80,
} as const;

export const MIN_WORK_NAME_LENGTH = 3;

export const WORK_STATES = ["Planeada", "Em curso", "Concluída", "Atrasada"] as const;
export type WorkState = (typeof WORK_STATES)[number];

export const PHOTO_STAGES = ["Antes", "Durante", "Depois"] as const;
export type PhotoStage = (typeof PHOTO_STAGES)[number];

export const WORK_DOCUMENT_TYPES = [
  "Orçamento de obra",
  "Planta",
  "Licença",
  "Fotografia de obra",
  "Fatura",
  "Outro",
] as const;

/** Categorias de obra enviadas pelo cliente: as únicas aceites no formulário e na importação por Excel. */
export const BUDGET_CATEGORIES: readonly string[] = [
  "Estaleiro e Demolições",
  "Estrutura e OSB",
  "Eletricidade e Canalização",
  "Pladur",
  "Carpintaria",
  "Revestimentos",
  "Caixilharia",
  "Pintura",
  "Loiças e Equipamentos",
  "Empreitada Geral",
];

/** Categoria da lista escrita de outra forma (maiúsculas, espaços) → nome da lista; desconhecida → o texto como veio. */
export function normalizeBudgetCategory(text: string): string {
  const key = text.trim().replace(/\s+/g, " ").toLowerCase();
  return BUDGET_CATEGORIES.find((category) => category.toLowerCase() === key) ?? text.trim();
}

export interface NumberRule {
  min: number;
  max: number;
  decimals: number;
}

export const MONEY: NumberRule = { min: 0, max: 99_999_999, decimals: 2 };

/** % concluída de uma etapa (item de orçamento): inteiro de 0 a 100. */
export const PROGRESS: NumberRule = { min: 0, max: 100, decimals: 0 };

export function fitsRule(value: number, rule: NumberRule = MONEY): boolean {
  if (!Number.isFinite(value) || value < rule.min || value > rule.max) return false;
  const factor = 10 ** rule.decimals;
  return Math.abs(Math.round(value * factor) - value * factor) < 1e-6;
}

/** Valida o nome de uma obra. */
export function workNameError(name: string): string | undefined {
  const trimmed = name.trim();
  if (!trimmed) return "Indique o nome da obra.";
  if (trimmed.length < MIN_WORK_NAME_LENGTH) {
    return `Escreva pelo menos ${MIN_WORK_NAME_LENGTH} caracteres.`;
  }
  if (trimmed.length > WORK_TEXT_LIMITS.name) {
    return `Máximo de ${WORK_TEXT_LIMITS.name} caracteres.`;
  }
  return undefined;
}

/** Valida a coerência entre data de início e fim. */
export function datesError(startDate?: string, endDate?: string): string | undefined {
  if (!startDate || !endDate) return undefined;
  if (endDate < startDate) {
    return "A data de fim tem de ser posterior ou igual à data de início.";
  }
  return undefined;
}

export interface WorkFormValues {
  name: string;
  operationId?: number | string;
  state?: WorkState;
  plannedStartDate?: string;
  plannedEndDate?: string;
  realStartDate?: string;
  realEndDate?: string;
  notes?: string;
}

/** Valida o formulário de obra. */
export function workFormErrors(values: WorkFormValues): Record<string, string> {
  const errors: Record<string, string> = {};

  const nameErr = workNameError(values.name);
  if (nameErr) errors.name = nameErr;

  if (!values.operationId) {
    errors.operationId = "Selecione uma operação.";
  }

  const plannedDatesErr = datesError(values.plannedStartDate, values.plannedEndDate);
  if (plannedDatesErr) {
    errors.plannedEndDate = plannedDatesErr;
  }

  const realDatesErr = datesError(values.realStartDate, values.realEndDate);
  if (realDatesErr) {
    errors.realEndDate = realDatesErr;
  }

  if (values.notes && values.notes.length > WORK_TEXT_LIMITS.notes) {
    errors.notes = `Máximo de ${WORK_TEXT_LIMITS.notes} caracteres.`;
  }

  return errors;
}

export interface BudgetItemValues {
  categoryName: string;
  contractorName: string;
  budgetedValue: number;
  contractedValue: number;
  executedValue: number;
  invoicedValue: number;
  paidValue: number;
  /** % concluída da etapa (0–100). */
  progressPercent?: number;
  plannedStartDate?: string;
  plannedEndDate?: string;
  realStartDate?: string;
  realEndDate?: string;
}

/** Período da obra, de "aaaa-mm-dd" a "aaaa-mm-dd"; um dos lados pode faltar. */
export interface WorkPeriod {
  from?: string;
  to?: string;
}

interface WorkDates {
  plannedStartDate?: string;
  plannedEndDate?: string;
  realStartDate?: string;
  realEndDate?: string;
}

/**
 * Período em que os itens de orçamento podem ter datas: do início mais cedo (previsto ou real) ao fim mais tarde.
 * Uma obra já começada e ainda sem fim real estende-se até hoje, porque pode estar atrasada.
 * Ex.: previsto 01/03–30/06, real desde 10/03, hoje 15/07 → { from: "…-03-01", to: "…-07-15" }.
 */
export function workPeriod(work: WorkDates, today: string): WorkPeriod {
  const starts = [work.plannedStartDate, work.realStartDate].filter((d): d is string => Boolean(d));
  const ongoingEnd = work.realStartDate && !work.realEndDate ? today : undefined;
  const ends = [work.plannedEndDate, work.realEndDate, ongoingEnd].filter((d): d is string => Boolean(d));
  return {
    from: starts.length ? starts.sort()[0] : undefined,
    to: ends.length ? ends.sort()[ends.length - 1] : undefined,
  };
}

const BUDGET_DATE_FIELDS = [
  ["plannedStartDate", "plannedEndDate", "previsto"],
  ["realStartDate", "realEndDate", "real"],
] as const;

function budgetDatesErrors(values: BudgetItemValues, period?: WorkPeriod): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const [startKey, endKey] of BUDGET_DATE_FIELDS) {
    for (const key of [startKey, endKey]) {
      const date = values[key];
      if (!date) continue;
      if (!isValidIsoDate(date)) errors[key] = "Data inválida.";
      else if (period?.from && date < period.from) errors[key] = `A data não pode ser anterior ao início da obra (${formatIsoDate(period.from)}).`;
      else if (period?.to && date > period.to) errors[key] = `A data não pode ser posterior ao fim da obra (${formatIsoDate(period.to)}).`;
    }
    const orderError = datesError(values[startKey], values[endKey]);
    if (orderError && !errors[endKey]) errors[endKey] = orderError;
  }
  return errors;
}

/**
 * Validação de um item de orçamento:
 * Regras:
 * - pago <= faturado <= contratado
 * - executado <= contratado
 * - datas opcionais: fim >= início e dentro do período da obra (`workPeriod`)
 */
export function budgetItemErrors(values: BudgetItemValues, period?: WorkPeriod): Record<string, string> {
  const errors: Record<string, string> = budgetDatesErrors(values, period);

  const cat = values.categoryName.trim();
  if (!cat) {
    errors.categoryName = "Indique a categoria.";
  } else if (cat.length > WORK_TEXT_LIMITS.categoryName) {
    errors.categoryName = `Máximo de ${WORK_TEXT_LIMITS.categoryName} caracteres.`;
  } else if (!BUDGET_CATEGORIES.includes(cat)) {
    errors.categoryName = "Categoria inválida: use uma das categorias da lista.";
  }

  const contractor = values.contractorName.trim();
  if (!contractor) {
    errors.contractorName = "Indique o empreiteiro.";
  } else if (contractor.length > WORK_TEXT_LIMITS.contractorName) {
    errors.contractorName = `Máximo de ${WORK_TEXT_LIMITS.contractorName} caracteres.`;
  }

  if (!fitsRule(values.budgetedValue) || values.budgetedValue < 0) {
    errors.budgetedValue = "Valor previsto inválido.";
  }
  if (!fitsRule(values.contractedValue) || values.contractedValue < 0) {
    errors.contractedValue = "Valor contratado inválido.";
  }
  if (!fitsRule(values.executedValue) || values.executedValue < 0) {
    errors.executedValue = "Valor executado inválido.";
  }
  if (!fitsRule(values.invoicedValue) || values.invoicedValue < 0) {
    errors.invoicedValue = "Valor faturado inválido.";
  }
  if (!fitsRule(values.paidValue) || values.paidValue < 0) {
    errors.paidValue = "Valor pago inválido.";
  }
  if (values.progressPercent !== undefined && !fitsRule(values.progressPercent, PROGRESS)) {
    errors.progressPercent = "Indique uma percentagem inteira entre 0 e 100.";
  }

  // Regras de negócio
  if (values.executedValue > values.contractedValue) {
    errors.executedValue = "O valor executado não pode exceder o valor contratado.";
  }

  if (values.invoicedValue > values.contractedValue) {
    errors.invoicedValue = "O valor faturado não pode exceder o valor contratado.";
  }

  if (values.paidValue > values.invoicedValue) {
    errors.paidValue = "O valor pago não pode exceder o valor faturado.";
  }

  return errors;
}

/** Calcula o desvio em dias entre a data prevista e a data real (ou hoje). */
export function calcWorkDeviation(
  plannedEndDate?: string,
  realEndDate?: string,
  isCompleted?: boolean,
): { days: number; label: string; tone: "green" | "red" | "neutral" } {
  if (!plannedEndDate) {
    return { days: 0, label: "—", tone: "neutral" };
  }

  const targetDate = realEndDate
    ? new Date(realEndDate)
    : isCompleted
      ? new Date()
      : new Date();

  const planned = new Date(plannedEndDate);
  const diffMs = targetDate.getTime() - planned.getTime();
  const days = Math.round(diffMs / (1000 * 60 * 60 * 24));

  if (days > 0) {
    return { days, label: `+${days} dias`, tone: "red" };
  }
  if (days < 0) {
    return { days, label: `${days} dias`, tone: "green" };
  }
  return { days: 0, label: "Sem desvio", tone: "neutral" };
}


export interface PlanningProgress {
  /** Falso quando faltam as datas previstas. */
  hasPlan: boolean;
  /** Duração prevista em dias, contando o primeiro e o último. */
  totalDays: number;
  /** Dia do prazo em que estamos (0 antes de começar, no máximo `totalDays`). */
  dayNumber: number;
  /** Dias que faltam para começar (0 se já começou). */
  daysToStart: number;
  /** Percentagem do prazo já decorrida (0 a 100). */
  elapsedPercent: number;
  executedPercent: number;
  /** Dias depois do fim previsto, se a obra não está concluída. */
  overdueDays: number;
  isLate: boolean;
  /** Texto curto, como "Dia 45 de 120 · 38% do prazo · 30% executado". */
  label: string;
  /** O mesmo texto sem o "Atrasada X dias" inicial, para mostrar ao lado de um `Pill`. */
  detail: string;
}

interface PlanningInput {
  plannedStartDate?: string;
  plannedEndDate?: string;
  executedPercent: number;
  state: WorkState;
}

/**
 * Quanto do prazo previsto já passou, comparado com a execução.
 * Exemplos (prazo de 01/03 a 29/06 = 121 dias, 30% executado):
 * - hoje 14/04 → Dia 45 de 121 · 37,2% do prazo · 30% executado
 * - hoje 10/07, obra em curso → isLate, overdueDays 11, label "Atrasada 11 dias · Prazo de 121 dias terminado · 30% executado"
 * - hoje 10/07, obra concluída → não está atrasada
 * - sem datas → hasPlan falso, label "Sem planeamento definido"
 */
export function planningProgress(work: PlanningInput, today: string): PlanningProgress {
  const executedPercent = Math.max(0, Math.min(100, work.executedPercent));
  const { plannedStartDate: start, plannedEndDate: end } = work;
  if (!start || !end || end < start) {
    const label = "Sem planeamento definido";
    return { hasPlan: false, totalDays: 0, dayNumber: 0, daysToStart: 0, elapsedPercent: 0, executedPercent, overdueDays: 0, isLate: false, label, detail: label };
  }

  const totalDays = daysBetween(start, end) + 1;
  const dayNumber = Math.max(0, Math.min(totalDays, daysBetween(start, today) + 1));
  const daysToStart = Math.max(0, daysBetween(today, start));
  const elapsedPercent = Math.round((dayNumber / totalDays) * 1000) / 10;
  const overdueDays = work.state === "Concluída" ? 0 : Math.max(0, daysBetween(end, today));
  const isLate = overdueDays > 0;

  const executed = `${formatPercent(executedPercent, executedPercent % 1 ? 1 : 0)} executado`;
  const detail = isLate
    ? `Prazo de ${totalDays} dias terminado · ${executed}`
    : daysToStart > 0
      ? `Começa daqui a ${daysToStart} ${daysToStart === 1 ? "dia" : "dias"} · ${totalDays} dias previstos`
      : `Dia ${dayNumber} de ${totalDays} · ${formatPercent(elapsedPercent, elapsedPercent % 1 ? 1 : 0)} do prazo · ${executed}`;
  const label = isLate ? `Atrasada ${overdueDays} ${overdueDays === 1 ? "dia" : "dias"} · ${detail}` : detail;

  return { hasPlan: true, totalDays, dayNumber, daysToStart, elapsedPercent, executedPercent, overdueDays, isLate, label, detail };
}

/**
 * Estado de um item de orçamento a partir das datas, com os mesmos nomes do estado da obra:
 * categoria marcada como concluída ou com fim real → Concluída; fim previsto já passou → Atrasada;
 * com início real → Em curso; senão Planeada.
 */
export function budgetItemState(item: WorkDates & { completed?: boolean }, today: string): WorkState {
  if (item.completed || item.realEndDate) return "Concluída";
  if (item.plannedEndDate && item.plannedEndDate < today) return "Atrasada";
  if (item.realStartDate) return "Em curso";
  return "Planeada";
}

interface ProgressItem {
  budgetedValue: number;
  progressPercent?: number;
  completed?: boolean;
}

/** % concluída de uma etapa: 100 se a categoria foi marcada como concluída, senão o valor indicado (0 a 100). */
export function budgetItemProgress(item: ProgressItem): number {
  if (item.completed) return 100;
  return Math.max(0, Math.min(100, item.progressPercent ?? 0));
}

/**
 * % executada da obra: média das etapas pesada pelo valor orçamentado, com uma casa decimal.
 * Ex.: 8 000 € a 100% e 2 000 € a 50% → 90%. Sem valores orçamentados, usa a média simples.
 */
export function weightedProgress(items: ProgressItem[]): number {
  if (!items.length) return 0;
  const weight = (item: ProgressItem) => Math.max(0, item.budgetedValue || 0);
  const totalBudget = items.reduce((sum, item) => sum + weight(item), 0);
  const average =
    totalBudget > 0
      ? items.reduce((sum, item) => sum + budgetItemProgress(item) * weight(item), 0) / totalBudget
      : items.reduce((sum, item) => sum + budgetItemProgress(item), 0) / items.length;
  return Math.round(average * 10) / 10;
}
