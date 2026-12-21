import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";

import { ApiError } from "../api/client";
import {
  cancelOperation,
  createOperation,
  getOperation,
  getOperationOptions,
  getOperations,
  getOperationFinance,
  listOperationChoices,
  moveOperationPhase,
  saveOperationFinance,
  type NewOperation,
  type OperationCard,
  type OperationDetail,
  type OperationFinanceValues,
} from "../api/operationsApi";
import type { FinanceDraft } from "./useFinanceDraft";

const listKey = ["operations"] as const;
const detailKey = (id: number) => ["operation", id] as const;
/** Finanças de todas as operações: as obras e os investimentos mudam-nas sem saber de que operação são. */
export const operationFinanceRootKey = ["operationFinance"] as const;
const financeKey = (id: number) => [...operationFinanceRootKey, id] as const;

/** Depois de mudar uma obra ou um investimento: o custo de obra e a % dos investidores vêm deles. */
export function invalidateOperationFinance(client: QueryClient) {
  return client.invalidateQueries({ queryKey: operationFinanceRootKey });
}

function storeDetail(client: QueryClient, detail: OperationDetail) {
  client.setQueryData(detailKey(detail.id), detail);
  return client.invalidateQueries({ queryKey: listKey });
}

export function useOperations() {
  return useQuery({ queryKey: listKey, queryFn: getOperations });
}

/** Operações reais para um `Select`. A chave começa por "operations": atualiza-se com a lista. */
export function useOperationChoices() {
  return useQuery({ queryKey: [...listKey, "choices"], queryFn: listOperationChoices });
}

export function useOperation(id: number) {
  return useQuery({
    queryKey: detailKey(id),
    queryFn: () => getOperation(id),
    retry: (failures, error) => !(error instanceof ApiError && error.status === 404) && failures < 3,
  });
}

export function useOperationFinance(id: number) {
  return useQuery({ queryKey: financeKey(id), queryFn: () => getOperationFinance(id) });
}

export function useSaveOperationFinance() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, saved, current }: { id: number; saved: FinanceDraft<OperationFinanceValues>; current: FinanceDraft<OperationFinanceValues> }) =>
      saveOperationFinance(id, saved, current),
    onSuccess: (finance, { id }) => {
      // Mostra-se o que veio na resposta do PATCH; a lista e o resumo também mudam (margem, preços).
      client.setQueryData(financeKey(id), finance);
      return Promise.all([client.invalidateQueries({ queryKey: listKey }), client.invalidateQueries({ queryKey: detailKey(id) })]);
    },
  });
}

export function useOperationOptions() {
  return useQuery({ queryKey: ["operationOptions"], queryFn: getOperationOptions, staleTime: 60_000 });
}

export function useCreateOperation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: NewOperation) => createOperation(input),
    onSuccess: (detail) => {
      client.setQueryData(detailKey(detail.id), detail);
      return Promise.all([
        client.invalidateQueries({ queryKey: listKey }),
        client.invalidateQueries({ queryKey: ["operationOptions"] }),
        client.invalidateQueries({ queryKey: ["opportunities"] }),
        client.invalidateQueries({ queryKey: ["opportunity", detail.opportunityId] }),
      ]);
    },
  });
}

export function useMoveOperationPhase() {
  const client = useQueryClient();
  const patch = (id: number, changes: Pick<OperationCard, "phaseIndex" | "daysInPhase">) => {
    client.setQueryData<OperationCard[]>(listKey, (cards) => cards?.map((card) => (card.id === id ? { ...card, ...changes } : card)));
    client.setQueryData<OperationDetail>(detailKey(id), (detail) => detail && { ...detail, ...changes });
  };

  return useMutation({
    mutationFn: ({ id, phaseIndex }: { id: number; phaseIndex: number }) => moveOperationPhase(id, phaseIndex),
    onMutate: async ({ id, phaseIndex }) => {
      await Promise.all([client.cancelQueries({ queryKey: listKey }), client.cancelQueries({ queryKey: detailKey(id) })]);
      const previous =
        client.getQueryData<OperationCard[]>(listKey)?.find((card) => card.id === id) ??
        client.getQueryData<OperationDetail>(detailKey(id));
      patch(id, { phaseIndex, daysInPhase: 0 });
      return { previous };
    },
    onError: (_error, { id }, context) => {
      if (context?.previous) patch(id, { phaseIndex: context.previous.phaseIndex, daysInPhase: context.previous.daysInPhase });
    },
    onSettled: (_data, _error, { id }) =>
      Promise.all([client.invalidateQueries({ queryKey: listKey }), client.invalidateQueries({ queryKey: detailKey(id) })]),
  });
}

export function useCancelOperation() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: number; reason: string }) => cancelOperation(id, reason),
    onSuccess: (_detail, { id }) => {
      client.removeQueries({ queryKey: detailKey(id) });
      return client.invalidateQueries({ queryKey: listKey });
    },
  });
}
