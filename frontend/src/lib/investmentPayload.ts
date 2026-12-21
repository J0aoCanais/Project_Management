import type { InvestmentInput } from "../api/investorsApi";

// Registar um investimento: corpo do pedido, capital livre e erros do backend em português.
// Só importa tipos, de propósito: os testes (`npm test`) correm este ficheiro diretamente no Node.

export type InvestmentErrors = Partial<Record<keyof InvestmentInput, string>>;

export const DUPLICATE_OPERATION = "Este investidor já participa nesta operação.";

/** Corpo de POST /api/investors/:id/investments. O backend recusa campos a mais (400). */
export function investmentToApi(input: InvestmentInput) {
  return {
    operation_id: input.operationId,
    committed_value: input.committedValue,
    profit_division: input.profitSharePercent,
    participation_percentage: input.participationPercent,
    return_type: input.returnType,
    return_rate: input.returnRate,
    agreement_date: input.agreementDate,
  };
}

/** Quanto o investidor ainda pode comprometer, ou `null` sem capital disponível definido (o backend não limita). */
export function freeCapital(availableCapital: number, committedCapital: number): number | null {
  if (availableCapital <= 0) return null;
  return Math.max(0, Math.round((availableCapital - committedCapital) * 100) / 100);
}

const FIELDS: Record<string, [keyof InvestmentInput, string]> = {
  operation_id: ["operationId", "Esta operação já não existe. Escolha outra."],
  committed_value: ["committedValue", "O valor comprometido não é válido."],
  profit_division: ["profitSharePercent", "Partilha de lucros: percentagem inteira entre 0 e 100."],
  participation_percentage: ["participationPercent", "Indique a participação (até 100%)."],
  return_type: ["returnType", "Escolha o tipo de retorno."],
  return_rate: ["returnRate", "Taxa entre 0 e 100%."],
  agreement_date: ["agreementDate", "Indique a data do acordo."],
};

/** Erros do pedido: por campo do formulário e, se não forem de nenhum campo, uma mensagem geral. */
export function investmentServerErrors(error: unknown): { fields: InvestmentErrors; general?: string } {
  if (!error) return { fields: {} };
  const { status, fields = {} } = error as { status?: number; fields?: Record<string, string[]> };
  if (status === undefined) return { fields: {}, general: "Não foi possível contactar o servidor. Verifique a ligação e tente novamente." };
  if (status === 403) return { fields: {}, general: "Não tem permissão para registar investimentos." };
  if (status === 404) return { fields: {}, general: "Este investidor não existe ou foi eliminado." };
  if (status === 409) return { fields: { operationId: DUPLICATE_OPERATION } };
  if (status >= 500) return { fields: {}, general: "O servidor não conseguiu registar o investimento. Tente novamente mais tarde." };

  const result: InvestmentErrors = {};
  for (const [name, messages] of Object.entries(fields)) {
    const known = FIELDS[name];
    if (!known) continue;
    const overCapital = name === "committed_value" && messages.some((message) => message.includes("available capital"));
    result[known[0]] = overCapital ? "O valor ultrapassa o capital livre do investidor." : known[1];
  }
  if (Object.keys(result).length) return { fields: result };
  return { fields: {}, general: "Não foi possível registar o investimento. Confirme os dados e tente novamente." };
}
