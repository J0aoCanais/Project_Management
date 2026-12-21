// Erros do backend dos investidores (em inglês, por campo) → mensagens em português para o formulário.
// Não importa nada de propósito: os testes (`npm test`) correm este ficheiro diretamente no Node.

const FIELD_MESSAGES: Record<string, string> = {
  type: "Escolha se é particular ou empresa.",
  available_capital: "O capital disponível não é válido.",
  risk_profile: "O perfil de risco não é válido.",
  preferred_zone_ids: "Uma das zonas preferidas já não existe. Tire-a e tente novamente.",
  min_amount: "O montante mínimo não é válido: não pode passar o máximo nem o capital disponível.",
  max_amount: "O montante máximo não é válido: não pode ser inferior ao mínimo nem passar o capital disponível.",
  preferred_terms: "Os prazos preferidos não são válidos.",
  relation_status: "O estado da relação não é válido.",
  notes: "As notas do perfil não são válidas.",
  contact_id: "O contacto escolhido já não existe.",
  id: "Este investidor não existe ou foi eliminado.",
  "new_contact.name": "O nome do contacto não é válido.",
  "new_contact.email": "O email do contacto não é válido.",
  "new_contact.phone_number": "O telemóvel do contacto não é válido.",
  "new_contact.company_name": "A empresa do contacto não é válida.",
  "new_contact.address": "A morada do contacto não é válida.",
  "new_contact.nif": "O NIF do contacto não é válido.",
  "new_contact.notes": "As notas do contacto não são válidas.",
  "new_contact.zone_id": "A zona do contacto não é válida.",
};

const GENERIC = "Não foi possível guardar o investidor. Confirme os dados e tente novamente.";

/** Uma lista com erro num dos itens vem como "preferred_zone_ids.0": usa a mensagem do campo. */
const fieldMessage = (field: string) => FIELD_MESSAGES[field] ?? FIELD_MESSAGES[field.replace(/\.\d+$/, "")];

/** Mensagens a mostrar, sem repetidas. Recebe o `ApiError` de um pedido, ou o erro de rede. */
export function investorErrorMessages(error: unknown): string[] {
  const { status, fields = {} } = (error ?? {}) as { status?: number; fields?: Record<string, string[]> };
  if (status === undefined) return ["Não foi possível contactar o servidor. Verifique a ligação e tente novamente."];
  if (status === 403) return ["Não tem permissão para alterar investidores."];
  if (status === 409) return ["Este contacto já é investidor."];
  if (status >= 500) return ["O servidor não conseguiu guardar o investidor. Tente novamente mais tarde."];
  const messages = Object.keys(fields).map((field) => fieldMessage(field) ?? GENERIC);
  return messages.length ? [...new Set(messages)] : [GENERIC];
}
