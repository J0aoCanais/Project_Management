import { budgetItemToApi as itemToApi, num } from "../lib/budgetPayload";
import { todayIso } from "../lib/format";
import type { WorkState } from "../lib/workRules";
import { ApiError, apiFetch } from "./client";

// Obras: endpoints do Flask em /api/works (ver docs/api/works.md).

export interface BudgetItem {
  id: number;
  categoryName: string;
  /** Contacto do tipo Empreiteiro (`contact_id`). */
  contactId: number | null;
  /** Nome do contacto, só para mostrar. */
  contractorName: string;
  budgetedValue: number;
  contractedValue: number;
  executedValue: number;
  invoicedValue: number;
  paidValue: number;
  /** % concluída da etapa (0–100), `completion_percentage`. */
  progressPercent: number;
  /** Categoria concluída: não é um campo do backend, é `completion_percentage` = 100. */
  completed: boolean;
  plannedStartDate?: string;
  plannedEndDate?: string;
  realStartDate?: string;
  realEndDate?: string;
}

/** Item a gravar: sem `id` cria (POST), com `id` altera (PATCH). */
export type NewBudgetItem = Omit<BudgetItem, "id" | "completed" | "contractorName"> & { id?: number; contractorName?: string };

/** Acrescentar aos itens que já existem ou substituir o orçamento inteiro. */
export type BudgetImportMode = "append" | "replace";

export interface WorkCard {
  id: number;
  name: string;
  state: WorkState;
  plannedStartDate?: string;
  plannedEndDate?: string;
  realStartDate?: string;
  realEndDate?: string;
  operationId: number;
  operationCode: string;
  /** Zona da operação (o backend não devolve o nome da operação). */
  operationZone: string;
  /** % executada (`executed_percentage` do backend: média simples das etapas; `null` → 0). */
  executedPercent: number;
}

export interface BudgetTotals {
  budgeted: number;
  contracted: number;
  executed: number;
  invoiced: number;
  paid: number;
}

export interface WorkDetail extends WorkCard {
  notes?: string;
  totals: BudgetTotals;
  budgetItems: BudgetItem[];
}

export interface NewWorkInput {
  name: string;
  operationId: number;
  plannedStartDate?: string;
  plannedEndDate?: string;
  notes?: string;
}

/** Campos que o PATCH aceita. A operação não se muda depois de criada. */
export interface UpdateWorkInput {
  name?: string;
  state?: WorkState;
  plannedStartDate?: string;
  plannedEndDate?: string;
  realStartDate?: string;
  realEndDate?: string;
  notes?: string;
}

export interface WorkStatsSummary {
  activeCount: number;
  totalBudget: number;
  executedPercent: number;
  totalPaid: number;
}

export interface WorkOperation {
  id: number;
  code: string;
  zone: string;
}

export interface WorkFilterParams {
  query?: string;
  state?: string;
  operationId?: number;
  page: number;
  perPage: number;
}

export interface WorkPage {
  works: WorkCard[];
  total: number;
  pages: number;
  /** `summary` da mesma resposta: ignora a pesquisa e os filtros. */
  stats: WorkStatsSummary;
}

/** Tamanho mínimo da pesquisa no backend (ConstructionWorkListQuerySchema). */
export const MIN_WORK_SEARCH_LENGTH = 2;

/** "Código · zona", porque a resposta não traz o nome da operação. */
export function operationLabel(operation: { code: string; zone: string }): string {
  return operation.zone ? `${operation.code} · ${operation.zone}` : operation.code;
}

// ---- Formato do Flask ----

type Decimal = string | null;

const date = (value: string | null): string | undefined => value ?? undefined;

interface ApiOperation {
  id: number;
  code: string;
  zone: { name: string } | null;
}

interface ApiWork {
  id: number;
  name: string;
  state: WorkState;
  operation: ApiOperation | null;
  planned_start_date: string | null;
  planned_end_date: string | null;
  real_start_date: string | null;
  real_end_date: string | null;
  executed_percentage: Decimal;
}

interface ApiBudgetTotals {
  budgeted_value: Decimal;
  contracted_value: Decimal;
  executed_value: Decimal;
  invoiced_value: Decimal;
  paid_value: Decimal;
}

interface ApiWorkDetail extends ApiWork {
  notes: string | null;
  budget_totals: ApiBudgetTotals | null;
}

interface ApiBudgetItem extends ApiBudgetTotals {
  id: number;
  category_name: string;
  contact: { id: number; name: string } | null;
  planned_start_date: string | null;
  planned_end_date: string | null;
  real_start_date: string | null;
  real_end_date: string | null;
  completion_percentage: Decimal;
}

interface ApiWorkList {
  data: ApiWork[];
  pagination: { page: number; per_page: number; total: number; pages: number; has_next: boolean };
  summary: { works_in_progress: number; total_budget: Decimal; executed_percentage: Decimal; total_paid: Decimal };
}

function fromApi(work: ApiWork): WorkCard {
  return {
    id: work.id,
    name: work.name,
    state: work.state,
    plannedStartDate: date(work.planned_start_date),
    plannedEndDate: date(work.planned_end_date),
    realStartDate: date(work.real_start_date),
    realEndDate: date(work.real_end_date),
    operationId: work.operation?.id ?? 0,
    operationCode: work.operation?.code ?? "",
    operationZone: work.operation?.zone?.name ?? "",
    executedPercent: num(work.executed_percentage),
  };
}

function totalsFromApi(totals: ApiBudgetTotals | null): BudgetTotals {
  return {
    budgeted: num(totals?.budgeted_value),
    contracted: num(totals?.contracted_value),
    executed: num(totals?.executed_value),
    invoiced: num(totals?.invoiced_value),
    paid: num(totals?.paid_value),
  };
}

function itemFromApi(item: ApiBudgetItem): BudgetItem {
  const progressPercent = num(item.completion_percentage);
  return {
    id: item.id,
    categoryName: item.category_name,
    contactId: item.contact?.id ?? null,
    contractorName: item.contact?.name ?? "",
    budgetedValue: num(item.budgeted_value),
    contractedValue: num(item.contracted_value),
    executedValue: num(item.executed_value),
    invoicedValue: num(item.invoiced_value),
    paidValue: num(item.paid_value),
    progressPercent,
    completed: progressPercent >= 100,
    plannedStartDate: date(item.planned_start_date),
    plannedEndDate: date(item.planned_end_date),
    realStartDate: date(item.real_start_date),
    realEndDate: date(item.real_end_date),
  };
}

// ---- Erros em português ----

const FIELD_LABELS: Record<string, string> = {
  name: "nome da obra",
  state: "estado",
  notes: "notas",
  planned_start_date: "início previsto",
  planned_end_date: "fim previsto",
  real_start_date: "início real",
  real_end_date: "fim real",
  category_name: "categoria",
  contact_id: "empreiteiro",
  budgeted_value: "valor previsto",
  contracted_value: "valor contratado",
  executed_value: "valor executado",
  invoiced_value: "valor faturado",
  paid_value: "valor pago",
  completion_percentage: "% concluída",
  q: "pesquisa",
};

function messageFor(error: ApiError, notFound: string): string {
  const fields = Object.keys(error.fields);
  switch (error.status) {
    case 404:
      return notFound;
    case 409:
      return "Esta obra está concluída: já não pode ser alterada.";
    case 400:
      if (fields.includes("operation_id")) return "A operação escolhida não existe.";
      if (fields.includes("contact_id")) return "O empreiteiro escolhido já não existe nos contactos.";
      if (error.fields.real_end_date?.some((message) => message.includes("requires"))) return "Um fim real precisa de um início real.";
      if (fields.some((field) => field.endsWith("_date") && error.fields[field].some((message) => message.includes("before")))) {
        return "A data de fim não pode ser anterior à data de início.";
      }
      {
        const labels = fields.map((field) => FIELD_LABELS[field]).filter(Boolean);
        return labels.length ? `Valor inválido: ${labels.join(", ")}.` : "Os dados enviados não são válidos.";
      }
    default:
      return error.status >= 500 ? "Erro no servidor. Tente novamente daqui a pouco." : "Não foi possível concluir o pedido. Tente novamente.";
  }
}

/** `apiFetch` com as mensagens do backend (em inglês) trocadas por pt-PT. */
async function worksFetch<T>(path: string, init: RequestInit = {}, notFound = "Esta obra já não existe."): Promise<T> {
  try {
    return await apiFetch<T>(`/works${path}`, init);
  } catch (error) {
    if (error instanceof ApiError && error.status !== 401) throw new ApiError(error.status, messageFor(error, notFound), error.fields);
    throw error;
  }
}

const ITEM_NOT_FOUND = "Este item do orçamento já não existe. Recarregue a página.";

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

// ---- Pedidos ----

/** GET /works/?q=&state=&operation_id=&page=&per_page= */
export async function getWorks({ query = "", state = "", operationId, page, perPage }: WorkFilterParams): Promise<WorkPage> {
  const params = new URLSearchParams({ page: String(page), per_page: String(perPage) });
  const text = query.trim();
  if (text.length >= MIN_WORK_SEARCH_LENGTH) params.set("q", text);
  if (state) params.set("state", state);
  if (operationId) params.set("operation_id", String(operationId));
  const result = await worksFetch<ApiWorkList>(`/?${params}`);
  return {
    works: result.data.map(fromApi),
    total: result.pagination.total,
    pages: result.pagination.pages,
    stats: {
      activeCount: result.summary.works_in_progress,
      totalBudget: num(result.summary.total_budget),
      executedPercent: num(result.summary.executed_percentage),
      totalPaid: num(result.summary.total_paid),
    },
  };
}

/**
 * Operações das obras existentes, para o filtro e o formulário de nova obra.
 * TODO: trocar pelo endpoint de operações quando existir (branch OPE-01).
 */
export async function listWorkOperations(): Promise<WorkOperation[]> {
  const operations = new Map<number, WorkOperation>();
  for (let page = 1; ; page++) {
    const result = await getWorks({ page, perPage: 100 });
    for (const work of result.works) {
      if (work.operationId) operations.set(work.operationId, { id: work.operationId, code: work.operationCode, zone: work.operationZone });
    }
    if (page >= result.pages) break;
  }
  return [...operations.values()].sort((a, b) => a.code.localeCompare(b.code, "pt"));
}

/** GET /works/:id + GET /works/:id/items */
export async function getWork(id: number): Promise<WorkDetail> {
  const [work, items] = await Promise.all([
    worksFetch<{ data: ApiWorkDetail }>(`/${id}`),
    worksFetch<{ data: ApiBudgetItem[]; totals: ApiBudgetTotals }>(`/${id}/items`),
  ]);
  return {
    ...fromApi(work.data),
    notes: work.data.notes ?? undefined,
    totals: totalsFromApi(work.data.budget_totals ?? items.totals),
    budgetItems: items.data.map(itemFromApi),
  };
}

/** POST /works/ (nasce sempre "Planeada"). */
export async function createWork(input: NewWorkInput): Promise<WorkCard> {
  const body = {
    name: input.name,
    operation_id: input.operationId,
    planned_start_date: input.plannedStartDate || null,
    planned_end_date: input.plannedEndDate || null,
    notes: input.notes || null,
  };
  return fromApi((await worksFetch<{ data: ApiWork }>("/", json("POST", body))).data);
}

/** PATCH /works/:id só com os campos dados; texto e datas vazios vão como `null`. */
export async function updateWork(id: number, input: UpdateWorkInput): Promise<WorkCard> {
  const map = [
    ["name", "name"],
    ["state", "state"],
    ["plannedStartDate", "planned_start_date"],
    ["plannedEndDate", "planned_end_date"],
    ["realStartDate", "real_start_date"],
    ["realEndDate", "real_end_date"],
    ["notes", "notes"],
  ] as const;
  const body: Record<string, unknown> = {};
  for (const [key, apiKey] of map) if (input[key] !== undefined) body[apiKey] = input[key] || null;
  return fromApi((await worksFetch<{ data: ApiWork }>(`/${id}`, json("PATCH", body))).data);
}

/**
 * Fecha a obra: estado e datas reais no mesmo PATCH (depois de "Concluída" o backend recusa alterações).
 * Um fim real exige um início real: sem início real usa-se o início previsto, se já passou, senão hoje.
 */
export async function markWorkCompleted(work: Pick<WorkCard, "id" | "plannedStartDate" | "realStartDate" | "realEndDate">): Promise<WorkCard> {
  const today = todayIso();
  const realEndDate = work.realEndDate ?? today;
  const plannedStart = work.plannedStartDate && work.plannedStartDate <= realEndDate ? work.plannedStartDate : undefined;
  const realStartDate = work.realStartDate ?? plannedStart ?? realEndDate;
  return updateWork(work.id, { state: "Concluída", realStartDate, realEndDate });
}

/** DELETE /works/:id (arquiva; 204). */
export async function archiveWork(id: number): Promise<void> {
  await worksFetch<void>(`/${id}`, { method: "DELETE" });
}

/** POST /works/:id/items ou PATCH /works/:id/items/:itemId */
export async function saveBudgetItem(workId: number, item: NewBudgetItem): Promise<BudgetItem> {
  const request = item.id
    ? worksFetch<{ data: ApiBudgetItem }>(`/${workId}/items/${item.id}`, json("PATCH", itemToApi(item, true)), ITEM_NOT_FOUND)
    : worksFetch<{ data: ApiBudgetItem }>(`/${workId}/items`, json("POST", itemToApi(item, false)));
  return itemFromApi((await request).data);
}

/** Marca a categoria como concluída: PATCH com `completion_percentage` = 100. Para reabrir, edita-se a %. */
export async function setBudgetItemCompleted(workId: number, itemId: number): Promise<BudgetItem> {
  const result = await worksFetch<{ data: ApiBudgetItem }>(`/${workId}/items/${itemId}`, json("PATCH", { completion_percentage: "100.00" }), ITEM_NOT_FOUND);
  return itemFromApi(result.data);
}

/** DELETE /works/:id/items/:itemId */
export async function deleteBudgetItem(workId: number, itemId: number): Promise<void> {
  await worksFetch<void>(`/${workId}/items/${itemId}`, { method: "DELETE" }, ITEM_NOT_FOUND);
}

/** Falha a meio da importação: `saved` linhas do ficheiro já ficaram gravadas. */
export class BudgetImportError extends ApiError {
  saved: number;
  constructor(status: number, message: string, saved: number) {
    super(status, message);
    this.saved = saved;
  }
}

/**
 * Importação do Excel. Não há endpoint de importação: grava linha a linha com POST /items
 * (as linhas já vêm validadas). Em "Substituir", primeiro cria as novas e só depois apaga as antigas,
 * para uma falha não deixar a obra sem orçamento. Uma falha a meio diz quantas ficaram gravadas.
 */
export async function importBudgetItems(workId: number, rows: { line: number; item: NewBudgetItem }[], mode: BudgetImportMode, existingIds: number[]): Promise<number> {
  let saved = 0;
  for (const { line, item } of rows) {
    try {
      await saveBudgetItem(workId, { ...item, id: undefined });
    } catch (error) {
      const reason = error instanceof Error ? error.message : "erro desconhecido";
      const kept = mode === "replace" ? " Os itens antigos não foram apagados." : "";
      throw new BudgetImportError(
        error instanceof ApiError ? error.status : 0,
        `Foram gravadas ${saved} de ${rows.length} linhas. A linha ${line} do Excel (${item.categoryName}) falhou: ${reason}${kept}`,
        saved,
      );
    }
    saved += 1;
  }
  if (mode === "replace") {
    for (const [index, itemId] of existingIds.entries()) {
      try {
        await deleteBudgetItem(workId, itemId);
      } catch (error) {
        const reason = error instanceof Error ? error.message : "erro desconhecido";
        throw new BudgetImportError(
          error instanceof ApiError ? error.status : 0,
          `As ${saved} linhas novas foram gravadas, mas só ${index} de ${existingIds.length} itens antigos foram apagados: ${reason} Apague os restantes à mão.`,
          saved,
        );
      }
    }
  }
  return saved;
}
