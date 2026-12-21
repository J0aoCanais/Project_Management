// Registar investimentos (INV-02): pedido, capital livre e erros. Corre com `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";

import { DUPLICATE_OPERATION, freeCapital, investmentServerErrors, investmentToApi } from "../src/lib/investmentPayload.ts";

test("o pedido leva só os campos do contrato", () => {
  const input = { operationId: 3, committedValue: 1500.5, profitSharePercent: 20, participationPercent: 25, returnType: "Juro fixo", returnRate: 8, agreementDate: "2026-11-08" };
  assert.deepEqual(investmentToApi(input), {
    operation_id: 3,
    committed_value: 1500.5,
    profit_division: 20,
    participation_percentage: 25,
    return_type: "Juro fixo",
    return_rate: 8,
    agreement_date: "2026-11-08",
  });
});

test("capital livre", () => {
  assert.equal(freeCapital(1000, 250), 750);
  assert.equal(freeCapital(0.3, 0.1), 0.2);
  assert.equal(freeCapital(1000, 1200), 0);
  assert.equal(freeCapital(0, 0), null);
});

test("409: já participa na operação", () => {
  assert.deepEqual(investmentServerErrors({ status: 409, fields: { operation_id: ["This investor is already associated with this operation."] } }), {
    fields: { operationId: DUPLICATE_OPERATION },
  });
});

test("400: cada erro fica no seu campo", () => {
  const capital = investmentServerErrors({ status: 400, fields: { committed_value: ["Committed value exceeds the investor's available capital."] } });
  assert.deepEqual(capital, { fields: { committedValue: "O valor ultrapassa o capital livre do investidor." } });
  const invalid = investmentServerErrors({ status: 400, fields: { committed_value: ["Not a valid number."], profit_division: ["Not a valid integer."] } });
  assert.deepEqual(Object.keys(invalid.fields), ["committedValue", "profitSharePercent"]);
  assert.equal(invalid.fields.committedValue, "O valor comprometido não é válido.");
});

test("erros sem campo têm uma mensagem geral em português", () => {
  assert.deepEqual(investmentServerErrors(null), { fields: {} });
  assert.match(investmentServerErrors({ status: 400, fields: { body: ["Request body must be valid JSON"] } }).general!, /^Não foi possível registar/);
  assert.match(investmentServerErrors({ status: 500, fields: {} }).general!, /^O servidor/);
  assert.match(investmentServerErrors(new TypeError("Failed to fetch")).general!, /^Não foi possível contactar/);
});
