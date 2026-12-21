import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";

import { ApiError } from "../api/client";
import {
  createInvestment,
  createInvestor,
  deleteInvestor,
  getInvestor,
  listInvestors,
  updateInvestorProfile,
  type InvestmentInput,
  type InvestorDetail,
  type InvestorProfile,
  type NewInvestorInput,
} from "../api/investorsApi";
import { invalidateOperationFinance } from "./useOperations";

const listKey = ["investors"] as const;
const detailKey = (id: number) => ["investor", id] as const;

/** Um contacto que passa a investidor, ou que é eliminado com ele, sai da lista de contactos. */
function refreshContacts(client: QueryClient, contactId: number) {
  void client.invalidateQueries({ queryKey: ["contacts"] });
  void client.invalidateQueries({ queryKey: ["contact", contactId] });
}

/** Guarda o detalhe devolvido pelo servidor e atualiza a lista. */
function storeDetail(client: QueryClient, detail: InvestorDetail) {
  client.setQueryData(detailKey(detail.id), detail);
  return client.invalidateQueries({ queryKey: listKey });
}

export function useInvestors() {
  return useQuery({ queryKey: listKey, queryFn: listInvestors });
}

export function useInvestor(id: number) {
  return useQuery({
    queryKey: detailKey(id),
    queryFn: () => getInvestor(id),
    enabled: Number.isFinite(id),
    retry: (failures, error) => !(error instanceof ApiError && error.status === 404) && failures < 3,
  });
}

export function useCreateInvestor() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: NewInvestorInput) => createInvestor(input),
    onSuccess: (detail) => {
      refreshContacts(client, detail.contactId);
      return storeDetail(client, detail);
    },
  });
}

export function useUpdateInvestor(id: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (profile: InvestorProfile) => updateInvestorProfile(id, profile),
    onSuccess: (detail) => storeDetail(client, detail),
  });
}

/** Elimina o investidor e o contacto dele (o backend apaga os dois). */
export function useDeleteInvestor(id: number, contactId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => deleteInvestor(id),
    onSuccess: () => {
      client.removeQueries({ queryKey: detailKey(id) });
      void client.invalidateQueries({ queryKey: listKey });
      refreshContacts(client, contactId);
    },
  });
}

export function useCreateInvestment(investorId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: InvestmentInput) => createInvestment(investorId, input),
    onSuccess: (detail, { operationId }) => {
      // A % dos investidores nas finanças da operação é a soma da partilha de lucros dos investimentos:
      // atualiza a operação, as listas e as finanças.
      void client.invalidateQueries({ queryKey: ["operation", operationId] });
      void client.invalidateQueries({ queryKey: ["operations"] });
      return Promise.all([storeDetail(client, detail), invalidateOperationFinance(client)]);
    },
    // Recusado: o capital ou as operações do investidor podem ter mudado noutro lado.
    onError: () => void client.invalidateQueries({ queryKey: detailKey(investorId) }),
  });
}
