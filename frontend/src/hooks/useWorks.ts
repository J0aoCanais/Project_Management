import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  createWork,
  deleteBudgetItem,
  getWork,
  getWorkOptions,
  getWorks,
  getWorkStats,
  importBudgetItems,
  markWorkCompleted,
  saveBudgetItem,
  setBudgetItemCompleted,
  updateWork,
  type BudgetImportMode,
  type NewBudgetItem,
  type NewWorkInput,
  type UpdateWorkInput,
  type WorkFilterParams,
} from "../api/worksApi";
import type { PhotoStage } from "../lib/workRules";
import { invalidateOperationFinance } from "./useOperations";

export function useWorks(filters?: WorkFilterParams) {
  return useQuery({
    queryKey: ["works", filters],
    queryFn: () => getWorks(filters),
    placeholderData: keepPreviousData,
  });
}

export function useWork(id: number) {
  return useQuery({
    queryKey: ["work", id],
    queryFn: () => getWork(id),
    enabled: !Number.isNaN(id) && id > 0,
  });
}

export function useWorkStats() {
  return useQuery({
    queryKey: ["works", "stats"],
    queryFn: getWorkStats,
  });
}

export function useWorkOptions() {
  return useQuery({
    queryKey: ["works", "options"],
    queryFn: getWorkOptions,
  });
}

export function useCreateWork() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: NewWorkInput) => createWork(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["works"] });
      // O custo de obra das finanças da operação vem dos itens das obras.
      void invalidateOperationFinance(queryClient);
    },
  });
}

export function useUpdateWork(id?: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id: workId, input }: { id: number; input: UpdateWorkInput }) => updateWork(workId, input),
    onSuccess: (_, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["works"] });
      // O custo de obra das finanças da operação vem dos itens das obras.
      void invalidateOperationFinance(queryClient);
      void queryClient.invalidateQueries({ queryKey: ["work", variables.id] });
      if (id) void queryClient.invalidateQueries({ queryKey: ["work", id] });
    },
  });
}

export function useMarkWorkCompleted() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => markWorkCompleted(id),
    onSuccess: (_, id) => {
      void queryClient.invalidateQueries({ queryKey: ["works"] });
      // O custo de obra das finanças da operação vem dos itens das obras.
      void invalidateOperationFinance(queryClient);
      void queryClient.invalidateQueries({ queryKey: ["work", id] });
    },
  });
}

export function useSaveBudgetItem(workId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (item: NewBudgetItem) => saveBudgetItem(workId, item),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["works"] });
      // O custo de obra das finanças da operação vem dos itens das obras.
      void invalidateOperationFinance(queryClient);
      void queryClient.invalidateQueries({ queryKey: ["work", workId] });
    },
  });
}

/** Marcar uma categoria do orçamento como concluída ou reabri-la. */
export function useSetBudgetItemCompleted(workId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, completed }: { itemId: number; completed: boolean }) => setBudgetItemCompleted(workId, itemId, completed),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["works"] });
      // O custo de obra das finanças da operação vem dos itens das obras.
      void invalidateOperationFinance(queryClient);
      void queryClient.invalidateQueries({ queryKey: ["work", workId] });
    },
  });
}

export function useDeleteBudgetItem(workId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemId: number) => deleteBudgetItem(workId, itemId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["works"] });
      // O custo de obra das finanças da operação vem dos itens das obras.
      void invalidateOperationFinance(queryClient);
      void queryClient.invalidateQueries({ queryKey: ["work", workId] });
    },
  });
}

export function useImportBudgetItems(workId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ items, mode }: { items: NewBudgetItem[]; mode: BudgetImportMode }) => importBudgetItems(workId, items, mode),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["works"] });
      // O custo de obra das finanças da operação vem dos itens das obras.
      void invalidateOperationFinance(queryClient);
      void queryClient.invalidateQueries({ queryKey: ["work", workId] });
    },
  });
}
