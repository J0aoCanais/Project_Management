// Corpo dos pedidos dos itens de orçamento das obras. Corre com `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";

import { budgetItemToApi, num } from "../src/lib/budgetPayload.ts";

const item = {
  categoryName: "Pintura",
  contactId: 7,
  budgetedValue: 1000,
  contractedValue: 0,
  executedValue: 0,
  invoicedValue: 0,
  paidValue: 0,
  progressPercent: 0,
  plannedStartDate: "2026-11-03",
  plannedEndDate: undefined,
};

test("ao criar, os valores a 0 e as datas vazias não são enviados", () => {
  assert.deepEqual(budgetItemToApi(item, false), {
    category_name: "Pintura",
    contact_id: 7,
    budgeted_value: "1000.00",
    planned_start_date: "2026-11-03",
  });
});

test("ao editar, os valores a 0 e as datas vazias vão como null", () => {
  assert.deepEqual(budgetItemToApi({ ...item, id: 3, progressPercent: 40 }, true), {
    category_name: "Pintura",
    contact_id: 7,
    budgeted_value: "1000.00",
    contracted_value: null,
    executed_value: null,
    invoiced_value: null,
    paid_value: null,
    planned_start_date: "2026-11-03",
    planned_end_date: null,
    real_start_date: null,
    real_end_date: null,
    completion_percentage: "40.00",
  });
});

test("ao editar, a % pode voltar a 0 (reabrir uma categoria)", () => {
  assert.equal(budgetItemToApi({ ...item, id: 3 }, true).completion_percentage, "0.00");
});

test("dinheiro e percentagens do backend em texto ou null passam a número", () => {
  assert.equal(num("1000.50"), 1000.5);
  assert.equal(num(null), 0);
  assert.equal(num(undefined), 0);
  assert.equal(num("abc"), 0);
});
