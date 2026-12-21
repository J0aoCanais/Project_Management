import type { OperationFinanceNumberKey, OperationFinanceValues } from "../api/operationsApi";
import { isValidIsoDate } from "./format";
import { fitsRule, MONEY, PERCENT, WHOLE_PERCENT, type NumberRule } from "./opportunityRules";

// Limites dos detalhes financeiros da operação (PATCH /operations/:id). Usados pelo formulário.

/** Custos extra por operação (o backend recusa mais). */
export const MAX_OPERATION_EXTRA_COSTS = 50;

export const OPERATION_FINANCE_RULES: Record<OperationFinanceNumberKey, NumberRule> = {
  realPurchasePrice: MONEY,
  advertisedPrice: MONEY,
  finalSalePrice: MONEY,
  imt: MONEY,
  stampTax: MONEY,
  registryCosts: MONEY,
  ircPercent: WHOLE_PERCENT,
  commissionPercent: PERCENT,
  commissionVatPercent: PERCENT,
};

export type OperationFinanceErrors = Partial<Record<keyof OperationFinanceValues, string>>;

/** Erros do formulário, por campo. Vazio quando se pode guardar. Nos campos de dinheiro, 0 quer dizer vazio. */
export function operationFinanceErrors(values: OperationFinanceValues): OperationFinanceErrors {
  const errors: OperationFinanceErrors = {};
  for (const key of Object.keys(OPERATION_FINANCE_RULES) as OperationFinanceNumberKey[]) {
    const rule = OPERATION_FINANCE_RULES[key];
    if (!fitsRule(values[key], rule)) errors[key] = `Valor entre ${rule.min} e ${rule.max.toLocaleString("pt-PT")}.`;
  }
  if (!errors.realPurchasePrice && values.realPurchasePrice <= 0) errors.realPurchasePrice = "Indique o preço de compra real.";
  if (errors.ircPercent) errors.ircPercent = "IRC: percentagem inteira entre 0 e 100.";
  if (values.saleDeedDate && !isValidIsoDate(values.saleDeedDate)) errors.saleDeedDate = "Data inválida.";
  return errors;
}

const MONEY_MESSAGE = "Indique um valor maior que 0 € ou deixe o campo vazio.";

/** Campo da API → campo do formulário e mensagem em português. */
const SERVER_FIELDS: Record<string, [keyof OperationFinanceValues, string]> = {
  real_purchase_price: ["realPurchasePrice", "Indique um preço de compra real maior que 0 €."],
  advertised_price: ["advertisedPrice", MONEY_MESSAGE],
  final_sale_price: ["finalSalePrice", MONEY_MESSAGE],
  imt: ["imt", MONEY_MESSAGE],
  stamp_tax: ["stampTax", MONEY_MESSAGE],
  registry_costs: ["registryCosts", MONEY_MESSAGE],
  sale_deed_date: ["saleDeedDate", "Data inválida (aaaa-mm-dd)."],
  irc: ["ircPercent", "IRC: percentagem inteira entre 0 e 100."],
  commission_percentage: ["commissionPercent", "Percentagem entre 0 e 100."],
  commission_vat_percentage: ["commissionVatPercent", "Percentagem entre 0 e 100."],
};

/** Um 400 do servidor, repartido: erros dos campos, dos custos extra, e o resto (sem campo no ecrã). */
export function operationServerErrors(fields: Record<string, string[]>): { values: OperationFinanceErrors; extras?: string; other?: string } {
  const values: OperationFinanceErrors = {};
  let extras: string | undefined;
  let other: string | undefined;
  for (const key of Object.keys(fields)) {
    const known = SERVER_FIELDS[key];
    if (known) values[known[0]] = known[1];
    else if (key === "other_costs") extras = `Reveja os outros custos: no máximo ${MAX_OPERATION_EXTRA_COSTS}, cada um com descrição e valor maior que 0 €.`;
    else other = "O servidor recusou os dados. Reveja os campos e tente novamente.";
  }
  return { values, extras, other };
}
