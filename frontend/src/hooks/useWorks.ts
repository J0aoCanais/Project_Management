import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ApiError } from "../api/client";
import {
  archiveWork,
  createWork,
  deleteBudgetItem,
  getWork,
  getWorks,
  importBudgetItems,
  listWorkOperations,
  markWorkCompleted,
  saveBudgetItem,
  setBudgetItemCompleted,
  updateWork,
  type BudgetImportMode,
  type NewBudgetItem,
  type NewWorkInput,
  type UpdateWorkInput,
  type WorkCard,
  type WorkFilterParams,
} from "../api/worksApi";

const listKey = ["works"] as const;
const detailKey = (id: number) => ["work", id] as const;

/** Uma obra que não existe (ou foi arquivada) não passa a existir por tentar de novo. */
const retryUnlessMissing = (failures: number, error: Error) => !(error instanceof ApiError && error.status === 404) && failures < 3;

/** Uma página da lista, com a pesquisa, os filtros e o `summary` do backend. */
export function useWorks(filters: WorkFilterParams) {
  return useQuery({
    queryKey: [...listKey, "page", filters],
    queryFn: () => getWorks(filters),
    placeholderData: keepPreviousData,
  });
}

/** Operações das obras já existentes (enquanto não há endpoint de operações). */
export function useWorkOperations() {
  return useQuery({ queryKey: [...listKey, "operations"], queryFn: listWorkOperations, staleTime: 60_000 });
}

export function useWork(id: number) {
  return useQuery({
    queryKey: detailKey(id),
    queryFn: () => getWork(id),
    enabled: !Number.isNaN(id) && id > 0,
    retry: retryUnlessMissing,
  });
}

/** Depois de gravar, a lista e o detalhe voltam a ser lidos do backend. */
function useInvalidateWork() {
  const queryClient = useQueryClient();
  return (id?: number) => {
    void queryClient.invalidateQueries({ queryKey: listKey });
    if (id) void queryClient.invalidateQueries({ queryKey: detailKey(id) });
  };
}

export function useCreateWork() {
  const invalidate = useInvalidateWork();
  return useMutation({
    mutationFn: (input: NewWorkInput) => createWork(input),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateWork() {
  const invalidate = useInvalidateWork();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: UpdateWorkInput }) => updateWork(id, input),
    onSuccess: (_, { id }) => invalidate(id),
  });
}

export function useMarkWorkCompleted() {
  const invalidate = useInvalidateWork();
  return useMutation({
    mutationFn: (work: Pick<WorkCard, "id" | "plannedStartDate" | "realStartDate" | "realEndDate">) => markWorkCompleted(work),
    onSuccess: (_, work) => invalidate(work.id),
  });
}

/** Depois de arquivar, a página volta à lista; o detalhe passa a dar 404 ("Esta obra não existe"). */
export function useArchiveWork() {
  const invalidate = useInvalidateWork();
  return useMutation({
    mutationFn: (id: number) => archiveWork(id),
    onSuccess: () => invalidate(),
  });
}

export function useSaveBudgetItem(workId: number) {
  const invalidate = useInvalidateWork();
  return useMutation({
    mutationFn: (item: NewBudgetItem) => saveBudgetItem(workId, item),
    onSuccess: () => invalidate(workId),
  });
}

/** Marcar uma categoria do orçamento como concluída (100%). Reabrir faz-se no formulário do item. */
export function useCompleteBudgetItem(workId: number) {
  const invalidate = useInvalidateWork();
  return useMutation({
    mutationFn: (itemId: number) => setBudgetItemCompleted(workId, itemId),
    onSuccess: () => invalidate(workId),
  });
}

export function useDeleteBudgetItem(workId: number) {
  const invalidate = useInvalidateWork();
  return useMutation({
    mutationFn: (itemId: number) => deleteBudgetItem(workId, itemId),
    onSuccess: () => invalidate(workId),
  });
}

export function useImportBudgetItems(workId: number) {
  const invalidate = useInvalidateWork();
  return useMutation({
    mutationFn: ({ rows, mode, existingIds }: { rows: { line: number; item: NewBudgetItem }[]; mode: BudgetImportMode; existingIds: number[] }) =>
      importBudgetItems(workId, rows, mode, existingIds),
    // Mesmo quando falha a meio, as linhas já gravadas têm de aparecer no orçamento.
    onSettled: () => invalidate(workId),
  });
}
