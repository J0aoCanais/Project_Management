import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addLeadContact,
  convertLead,
  createLead,
  getLead,
  importLeads,
  listLeadSources,
  listLeads,
  updateLead,
  updateLeadStatus,
  type LeadContactEntry,
  type LeadFilters,
  type LeadStatus,
  type NewLeadInput,
  type UpdateLeadInput,
} from "../api/leadsApi";

export function useLeads(filters: LeadFilters = {}) {
  return useQuery({
    queryKey: ["leads", filters],
    queryFn: () => listLeads(filters),
  });
}

export function useLead(id: number) {
  return useQuery({ queryKey: ["lead", id], queryFn: () => getLead(id), enabled: Number.isFinite(id) });
}

export function useLeadSources() {
  return useQuery({ queryKey: ["lead-sources"], queryFn: listLeadSources });
}

function useLeadMutation<TVariables, TResult>(
  mutationFn: (variables: TVariables) => Promise<TResult>,
  id?: number,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["leads"] });
      if (id !== undefined) void client.invalidateQueries({ queryKey: ["lead", id] });
    },
  });
}

export function useCreateLead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: NewLeadInput) => createLead(input),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["leads"] });
      void client.invalidateQueries({ queryKey: ["properties"] });
      void client.invalidateQueries({ queryKey: ["contacts"] });
    },
  });
}

export function useImportLeads() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (inputs: NewLeadInput[]) => importLeads(inputs),
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ["leads"] });
      void client.invalidateQueries({ queryKey: ["properties"] });
    },
  });
}

export function useUpdateLead(id: number) {
  return useLeadMutation((input: UpdateLeadInput) => updateLead(id, input), id);
}

export function useUpdateLeadStatus(id: number) {
  return useLeadMutation(
    ({ status, discardReason }: { status: LeadStatus; discardReason?: string }) =>
      updateLeadStatus(id, status, discardReason),
    id,
  );
}

export function useAddLeadContact(id: number) {
  return useLeadMutation((entry: Omit<LeadContactEntry, "id">) => addLeadContact(id, entry), id);
}

export function useConvertLead(id: number) {
  return useLeadMutation(() => convertLead(id), id);
}
