// Finanças da operação: leitura da API e corpo do PATCH. Corre com `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";

import type { ApiOperationFinance } from "../src/api/operationsApi.ts";
import { operationFinanceChanges, operationFinanceFromApi } from "../src/lib/operationFinance.ts";

const api: ApiOperationFinance = {
  id: 1,
  real_purchase_price: "100000.00",
  advertised_price: "150000.00",
  final_sale_price: null,
  sale_deed_date: null,
  imt: "5000.00",
  stamp_tax: null,
  registry_costs: "800.00",
  irc: 21,
  commission_percentage: "5.00",
  commission_vat_percentage: "23.00",
  other_costs: [{ id: 7, name: "Certidões", cost: "120.50" }],
  financials: {
    work_costs: "0.00",
    total_investment: "105920.50",
    total_margin: "39500.00",
    passive_investors_percentage: "12.50",
    passive_investors_margin: "4937.50",
    owner_margin: "34562.50",
  },
};

test("o dinheiro em texto passa a número e os vazios a 0", () => {
  const finance = operationFinanceFromApi(api);
  assert.equal(finance.values.realPurchasePrice, 100000);
  assert.equal(finance.values.finalSalePrice, 0);
  assert.equal(finance.values.stampTax, 0);
  assert.equal(finance.values.saleDeedDate, "");
  assert.deepEqual(finance.extras, [{ id: "7", label: "Certidões", value: 120.5 }]);
  assert.equal(finance.financials?.totalMargin, 39500);
  assert.equal(finance.financials?.investorsPercent, 12.5);
});

test("sem preço anunciado, os resultados vêm a null", () => {
  assert.equal(operationFinanceFromApi({ ...api, financials: null }).financials, null);
});

test("sem alterações, o corpo do PATCH vai vazio", () => {
  const saved = operationFinanceFromApi(api);
  assert.deepEqual(operationFinanceChanges(saved, { values: { ...saved.values }, extras: [...saved.extras] }), {});
});

test("só seguem os campos que mudaram; dinheiro a 0 vai como null", () => {
  const saved = operationFinanceFromApi(api);
  const current = {
    values: { ...saved.values, imt: 6000, registryCosts: 0, commissionPercent: 4.5, saleDeedDate: "2027-03-01" },
    extras: saved.extras,
  };
  assert.deepEqual(operationFinanceChanges(saved, current), {
    imt: "6000.00",
    registry_costs: null,
    commission_percentage: "4.50",
    sale_deed_date: "2027-03-01",
  });
});

test("os custos extra vão todos; os novos sem id", () => {
  const saved = operationFinanceFromApi(api);
  const current = { values: saved.values, extras: [...saved.extras, { id: "new-1", label: " Seguro ", value: 300 }] };
  assert.deepEqual(operationFinanceChanges(saved, current), {
    other_costs: [
      { id: 7, name: "Certidões", cost: "120.50" },
      { name: "Seguro", cost: "300.00" },
    ],
  });
});

test("apagar todos os custos envia uma lista vazia", () => {
  const saved = operationFinanceFromApi(api);
  assert.deepEqual(operationFinanceChanges(saved, { values: saved.values, extras: [] }), { other_costs: [] });
});
