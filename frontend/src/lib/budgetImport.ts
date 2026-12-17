// Leitura das linhas do template Excel de orçamento. Usa as mesmas regras do formulário do item (budgetItemErrors).

import type { NewBudgetItem } from "../api/worksApi";
import { isValidIsoDate, toIsoDate } from "./format";
import { BUDGET_CATEGORIES, budgetItemErrors, normalizeBudgetCategory, type WorkPeriod } from "./workRules";

export const BUDGET_IMPORT_COLUMNS = [
  "Categoria",
  "Empreiteiro",
  "Orçamentado",
  "Contratado",
  "Executado",
  "Faturado",
  "Pago",
  "Início previsto",
  "Fim previsto",
] as const;

export const BUDGET_IMPORT_LIMITS = { maxBytes: 2 * 1024 * 1024, maxRows: 500 } as const;

/** Linha de exemplo do template. */
export const BUDGET_TEMPLATE_SAMPLE: (string | number)[] = [
  BUDGET_CATEGORIES[2],
  "Instalações Elétricas Mondego",
  6500,
  6200,
  0,
  0,
  0,
  "01/03/2027",
  "31/03/2027",
];

/** Valor de uma célula, já sem fórmulas nem formatação. */
export type ImportCell = string | number | Date | null;

export interface ImportRow {
  /** Número da linha no Excel (o cabeçalho é a linha 1). */
  line: number;
  cells: ImportCell[];
}

export interface ParsedBudgetRow {
  line: number;
  item: NewBudgetItem;
  /** Mensagens em pt-PT, como "Linha 7: valor contratado inválido". */
  errors: string[];
}

const isBlank = (cell: ImportCell) => cell === null || (typeof cell === "string" && !cell.trim());

/**
 * Lê um valor em euros com vírgula ou ponto decimal: 1500 | "1500,50" | "1500.50" | "1.500,50" | "1,500.50" | "1 500 €".
 * Vazio → 0. Texto que não é número → null.
 */
export function parseImportNumber(cell: ImportCell): number | null {
  if (cell === null || isBlank(cell)) return 0;
  if (typeof cell === "number") return Number.isFinite(cell) ? cell : null;
  if (cell instanceof Date) return null;
  let text = cell.replace(/[€\s ]/g, "");
  const lastComma = text.lastIndexOf(",");
  const lastDot = text.lastIndexOf(".");
  if (lastComma >= 0 && lastDot >= 0) {
    // O separador que aparece por último é o decimal; o outro é de milhares.
    text = lastComma > lastDot ? text.replace(/\./g, "").replace(",", ".") : text.replace(/,/g, "");
  } else if (lastComma >= 0) {
    text = /^-?\d{1,3}(,\d{3})+$/.test(text) && text.split(",").length > 2 ? text.replace(/,/g, "") : text.replace(",", ".");
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(text)) {
    // "1.500" num Excel em pt-PT são mil e quinhentos.
    text = text.replace(/\./g, "");
  }
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  return Number(text);
}

/** Lê uma data do Excel (data, "dd/mm/aaaa" ou "aaaa-mm-dd"). Vazio → undefined; inválida → null. */
export function parseImportDate(cell: ImportCell): string | undefined | null {
  if (isBlank(cell)) return undefined;
  if (cell instanceof Date) {
    // O Excel guarda o dia sem fuso: lido como meia-noite UTC.
    return Number.isNaN(cell.getTime()) ? null : toIsoDate(new Date(cell.getUTCFullYear(), cell.getUTCMonth(), cell.getUTCDate()));
  }
  const text = String(cell).trim();
  const pt = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  const iso = pt ? `${pt[3]}-${pt[2].padStart(2, "0")}-${pt[1].padStart(2, "0")}` : text;
  return isValidIsoDate(iso) ? iso : null;
}

const text = (cell: ImportCell) => (isBlank(cell) ? "" : cell instanceof Date ? "" : String(cell).trim());

const MONEY_FIELDS = ["budgetedValue", "contractedValue", "executedValue", "invoicedValue", "paidValue"] as const;
const MONEY_LABELS: Record<(typeof MONEY_FIELDS)[number], string> = {
  budgetedValue: "valor orçamentado",
  contractedValue: "valor contratado",
  executedValue: "valor executado",
  invoicedValue: "valor faturado",
  paidValue: "valor pago",
};

const lowerFirst = (message: string) => message.charAt(0).toLowerCase() + message.slice(1).replace(/\.$/, "");

/**
 * Converte as linhas lidas em itens e junta os erros de cada uma. As linhas vazias são ignoradas.
 * O empreiteiro é um contacto do tipo Empreiteiro, procurado pelo nome: um nome que não exista é erro nessa linha.
 */
export function parseBudgetRows(rows: ImportRow[], period: WorkPeriod, contractors: { id: number; name: string }[]): ParsedBudgetRow[] {
  const contractorIds = new Map(contractors.map((c) => [c.name.trim().toLowerCase(), c.id]));

  return rows
    .filter((row) => row.cells.some((cell) => !isBlank(cell)))
    .map(({ line, cells }) => {
      const messages: string[] = [];
      const amounts = MONEY_FIELDS.map((field, index) => {
        const value = parseImportNumber(cells[2 + index] ?? null);
        if (value === null) messages.push(`${MONEY_LABELS[field]} inválido`);
        return value ?? 0;
      });
      const [plannedStartDate, plannedEndDate] = [cells[7] ?? null, cells[8] ?? null].map(parseImportDate);
      if (plannedStartDate === null) messages.push("início previsto inválido (use dd/mm/aaaa)");
      if (plannedEndDate === null) messages.push("fim previsto inválido (use dd/mm/aaaa)");

      const contractorName = text(cells[1] ?? null);
      const contactId = contractorIds.get(contractorName.toLowerCase()) ?? null;
      if (!contractorName) messages.push("indique o empreiteiro");
      else if (!contactId) messages.push(`o empreiteiro "${contractorName}" não existe nos contactos (tipo Empreiteiro)`);
      const item: NewBudgetItem = {
        // Só as categorias da lista do cliente; aceita-as escritas com outras maiúsculas.
        categoryName: normalizeBudgetCategory(text(cells[0] ?? null)),
        contractorName,
        contactId,
        budgetedValue: amounts[0],
        contractedValue: amounts[1],
        executedValue: amounts[2],
        invoicedValue: amounts[3],
        paidValue: amounts[4],
        progressPercent: 0,
        plannedStartDate: plannedStartDate ?? undefined,
        plannedEndDate: plannedEndDate ?? undefined,
      };

      // As mesmas regras do formulário; os campos que já falharam na leitura não se repetem.
      const ruleErrors = budgetItemErrors(item, period);
      const unreadable = new Set<string>([
        ...MONEY_FIELDS.filter((_, index) => parseImportNumber(cells[2 + index] ?? null) === null),
        ...(plannedStartDate === null ? ["plannedStartDate"] : []),
        ...(plannedEndDate === null ? ["plannedEndDate"] : []),
        "contactId",
      ]);
      for (const [field, message] of Object.entries(ruleErrors)) {
        if (!unreadable.has(field)) messages.push(lowerFirst(message));
      }

      return { line, item, errors: messages.map((message) => `Linha ${line}: ${message}`) };
    });
}
