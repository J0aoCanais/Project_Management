// Conversão entre a API das finanças da operação e o formulário. Sem dependências em tempo de execução,
// para poder ser testado com `npm test` (node --test).
import type { ApiOperationFinance, OperationFinance, OperationFinanceValues } from "../api/operationsApi";
import type { FinanceDraft } from "../hooks/useFinanceDraft";

/** O dinheiro vem como texto ("39500.00"); vazio ou `null` conta como 0. */
const num = (value: string | number | null | undefined): number => (value === null || value === undefined || value === "" ? 0 : Number(value));

export function operationFinanceFromApi(data: ApiOperationFinance): OperationFinance {
  const f = data.financials;
  return {
    values: {
      realPurchasePrice: num(data.real_purchase_price),
      advertisedPrice: num(data.advertised_price),
      finalSalePrice: num(data.final_sale_price),
      saleDeedDate: data.sale_deed_date ?? "",
      imt: num(data.imt),
      stampTax: num(data.stamp_tax),
      registryCosts: num(data.registry_costs),
      ircPercent: data.irc ?? 0,
      commissionPercent: num(data.commission_percentage),
      commissionVatPercent: num(data.commission_vat_percentage),
    },
    extras: (data.other_costs ?? []).map((cost) => ({ id: String(cost.id), label: cost.name, value: num(cost.cost) })),
    financials: f
      ? {
          workCosts: num(f.work_costs),
          totalInvestment: num(f.total_investment),
          totalMargin: num(f.total_margin),
          investorsPercent: num(f.passive_investors_percentage),
          investorsMargin: num(f.passive_investors_margin),
          ownerMargin: num(f.owner_margin),
        }
      : null,
  };
}

/** Campos de dinheiro: 0 quer dizer "vazio" e vai como `null` (o backend recusa 0). */
const MONEY_FIELDS: [keyof OperationFinanceValues, string][] = [
  ["realPurchasePrice", "real_purchase_price"],
  ["advertisedPrice", "advertised_price"],
  ["finalSalePrice", "final_sale_price"],
  ["imt", "imt"],
  ["stampTax", "stamp_tax"],
  ["registryCosts", "registry_costs"],
];

/** Corpo do `PATCH /operations/:id`: só os campos que mudaram em relação ao que está guardado. */
export function operationFinanceChanges(saved: FinanceDraft<OperationFinanceValues>, current: FinanceDraft<OperationFinanceValues>): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  const before = saved.values;
  const after = current.values;
  for (const [key, apiKey] of MONEY_FIELDS) {
    const value = after[key] as number;
    if (value !== before[key]) body[apiKey] = value > 0 ? value.toFixed(2) : null;
  }
  if (after.saleDeedDate !== before.saleDeedDate) body.sale_deed_date = after.saleDeedDate || null;
  if (after.ircPercent !== before.ircPercent) body.irc = Math.round(after.ircPercent);
  if (after.commissionPercent !== before.commissionPercent) body.commission_percentage = after.commissionPercent.toFixed(2);
  if (after.commissionVatPercent !== before.commissionVatPercent) body.commission_vat_percentage = after.commissionVatPercent.toFixed(2);
  // Os custos vão sempre todos juntos: os que ficam de fora são apagados pelo backend.
  if (JSON.stringify(current.extras) !== JSON.stringify(saved.extras)) {
    body.other_costs = current.extras.map((cost) => ({
      ...(/^\d+$/.test(cost.id) ? { id: Number(cost.id) } : {}),
      name: cost.label.trim(),
      cost: cost.value.toFixed(2),
    }));
  }
  return body;
}
