// Template e leitura do Excel de orçamento. O exceljs só é carregado (import()) quando é preciso, fora do bundle inicial.

import type { CellValue, Workbook } from "exceljs";

import { BUDGET_IMPORT_COLUMNS, BUDGET_IMPORT_LIMITS, BUDGET_TEMPLATE_SAMPLE, type ImportCell, type ImportRow } from "./budgetImport";
import { BUDGET_CATEGORIES } from "./workRules";

const SHEET_NAME = "Orçamento";
const CATEGORIES_SHEET = "Categorias";
const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

async function newWorkbook(): Promise<Workbook> {
  const { default: ExcelJS } = await import("exceljs");
  return new ExcelJS.Workbook();
}

/** Carrega o exceljs antes de ser preciso (por exemplo, quando se abre a importação). */
export function preloadExcel(): void {
  void import("exceljs");
}

/** Descarrega o template .xlsx: colunas, uma linha de exemplo e a folha "Categorias" com os valores válidos. */
export async function downloadBudgetTemplate(fileName = "template_orcamento_obra.xlsx"): Promise<void> {
  const workbook = await newWorkbook();
  const sheet = workbook.addWorksheet(SHEET_NAME);
  sheet.columns = BUDGET_IMPORT_COLUMNS.map((header, index) => ({ header, width: index < 2 ? 32 : 15 }));
  sheet.getRow(1).font = { bold: true };
  sheet.addRow(BUDGET_TEMPLATE_SAMPLE);

  const categories = workbook.addWorksheet(CATEGORIES_SHEET);
  categories.getColumn(1).width = 34;
  categories.addRow(["Categorias válidas"]).font = { bold: true };
  BUDGET_CATEGORIES.forEach((category) => categories.addRow([category]));

  // Lista pendente na coluna Categoria, com os valores da folha "Categorias".
  const lastCategoryRow = BUDGET_CATEGORIES.length + 1;
  for (let row = 2; row <= BUDGET_IMPORT_LIMITS.maxRows + 1; row += 1) {
    sheet.getCell(row, 1).dataValidation = {
      type: "list",
      allowBlank: true,
      formulae: [`${CATEGORIES_SHEET}!$A$2:$A$${lastCategoryRow}`],
    };
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], { type: XLSX_TYPE }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Valor simples de uma célula: resultado das fórmulas, texto das ligações e do texto formatado. */
function cellValue(value: CellValue): ImportCell {
  if (value === null || value === undefined) return null;
  if (typeof value === "number" || typeof value === "string" || value instanceof Date) return value;
  if (typeof value === "boolean") return String(value);
  if ("richText" in value) return value.richText.map((part) => part.text).join("");
  if ("formula" in value || "sharedFormula" in value) {
    const result = (value as { result?: CellValue }).result;
    return result === undefined ? null : cellValue(result);
  }
  if ("text" in value) return String(value.text);
  return null;
}

export class BudgetFileError extends Error {}

/**
 * Lê a primeira folha do ficheiro (sem o cabeçalho). Recusa ficheiros que não sejam .xlsx,
 * com mais de 2 MB ou com mais de 500 linhas preenchidas.
 */
export async function readBudgetFile(file: File): Promise<ImportRow[]> {
  if (!/\.xlsx$/i.test(file.name)) throw new BudgetFileError("Escolha um ficheiro Excel (.xlsx) feito a partir do template.");
  if (file.size > BUDGET_IMPORT_LIMITS.maxBytes) throw new BudgetFileError("O ficheiro tem mais de 2 MB.");

  const workbook = await newWorkbook();
  try {
    await workbook.xlsx.load(await file.arrayBuffer());
  } catch {
    throw new BudgetFileError("Não foi possível ler o ficheiro. Confirme que é um .xlsx válido.");
  }
  const sheet = workbook.getWorksheet(SHEET_NAME) ?? workbook.worksheets[0];
  if (!sheet) throw new BudgetFileError("O ficheiro não tem nenhuma folha.");

  const header = cellValue(sheet.getCell(1, 1).value);
  if (typeof header !== "string" || header.trim().toLowerCase() !== BUDGET_IMPORT_COLUMNS[0].toLowerCase()) {
    throw new BudgetFileError(`A primeira linha tem de ter o cabeçalho do template (${BUDGET_IMPORT_COLUMNS.join(", ")}).`);
  }

  const rows: ImportRow[] = [];
  sheet.eachRow((row, line) => {
    if (line === 1) return;
    const cells = BUDGET_IMPORT_COLUMNS.map((_, index) => cellValue(row.getCell(index + 1).value));
    if (cells.some((cell) => cell !== null && String(cell).trim() !== "")) rows.push({ line, cells });
  });
  if (rows.length > BUDGET_IMPORT_LIMITS.maxRows) {
    throw new BudgetFileError(`O ficheiro tem ${rows.length} linhas; o máximo são ${BUDGET_IMPORT_LIMITS.maxRows}.`);
  }
  return rows;
}
