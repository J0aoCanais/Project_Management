// Erros do backend dos investidores em português. Corre com `npm test`.
import assert from "node:assert/strict";
import { test } from "node:test";

import { investorErrorMessages } from "../src/lib/investorErrors.ts";

test("contacto que já é investidor", () => {
  assert.deepEqual(investorErrorMessages({ status: 409, fields: { contact_id: ["This contact already has an investor profile."] } }), ["Este contacto já é investidor."]);
});

test("erros por campo, incluindo os do contacto novo e os de listas", () => {
  const fields = { "new_contact.email": ["Not a valid email address."], "preferred_zone_ids.0": ["Not a valid integer."], "preferred_zone_ids.1": ["Not a valid integer."] };
  assert.deepEqual(investorErrorMessages({ status: 400, fields }), ["O email do contacto não é válido.", "Uma das zonas preferidas já não existe. Tire-a e tente novamente."]);
});

test("nunca mostra a mensagem em inglês do servidor", () => {
  assert.match(investorErrorMessages({ status: 400, fields: { body: ["Request body must be valid JSON"] } })[0], /^Não foi possível guardar/);
  assert.match(investorErrorMessages({ status: 500, fields: { server: ["Internal server error"] } })[0], /^O servidor não conseguiu/);
  assert.match(investorErrorMessages(new TypeError("Failed to fetch"))[0], /^Não foi possível contactar/);
});
