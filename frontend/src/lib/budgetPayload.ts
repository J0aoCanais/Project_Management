// Conversão dos valores de um item de orçamento para o formato do backend (docs/api/works.md).
// Sem imports de código, para se poder testar com `npm test`.

import type { NewBudgetItem } from "../api/worksApi";

/** "1000.00" ou null → número (null ou texto inválido → 0). */
export function num(value: string | null | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Número → texto com 2 casas, como o backend espera ("1000.00"). */
export function decimal(value: number): string {
  return value.toFixed(2);
}

const MONEY_FIELDS = [
  ["budgetedValue", "budgeted_value"],
  ["contractedValue", "contracted_value"],
  ["executedValue", "executed_value"],
  ["invoicedValue", "invoiced_value"],
  ["paidValue", "paid_value"],
] as const;

const DATE_FIELDS = [
  ["plannedStartDate", "planned_start_date"],
  ["plannedEndDate", "planned_end_date"],
  ["realStartDate", "real_start_date"],
  ["realEndDate", "real_end_date"],
] as const;

/**
 * Corpo do POST (criar) ou do PATCH (editar) de um item. O backend recusa valores a 0 (400):
 * ao criar não se enviam (ficam a 0 no backend); ao editar vão como `null`. As datas vazias também vão `null` ao editar.
 * Ex.: criar com previsto 1000 e o resto a 0 → { category_name, contact_id, budgeted_value: "1000.00" }.
 */
export function budgetItemToApi(item: NewBudgetItem, isUpdate: boolean): Record<string, unknown> {
  const body: Record<string, unknown> = { category_name: item.categoryName, contact_id: item.contactId };
  for (const [key, apiKey] of MONEY_FIELDS) {
    if (item[key] > 0) body[apiKey] = decimal(item[key]);
    else if (isUpdate) body[apiKey] = null;
  }
  for (const [key, apiKey] of DATE_FIELDS) {
    if (item[key]) body[apiKey] = item[key];
    else if (isUpdate) body[apiKey] = null;
  }
  if (item.progressPercent > 0 || isUpdate) body.completion_percentage = decimal(item.progressPercent);
  return body;
}
