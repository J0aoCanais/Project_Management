import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ApiError } from "../api/client";
import {
  getProperties,
  getProperty,
  getPropertyRelated,
  searchProperties,
  updateProperty,
  type PropertyInput,
  type PropertySearch,
} from "../api/propertiesApi";

const listKey = ["properties"] as const;
const detailKey = (id: number) => ["property", id] as const;

// Um registo que não existe não passa a existir por tentar de novo.
const retryUnlessMissing = (failures: number, error: Error) => !(error instanceof ApiError && error.status === 404) && failures < 3;

/** Página de imóveis com os filtros e a paginação do backend. */
export function useProperties(search: PropertySearch) {
  return useQuery({
    queryKey: [...listKey, "search", search],
    queryFn: () => searchProperties(search),
    // Mantém a página anterior enquanto a nova carrega, para a tabela não piscar.
    placeholderData: keepPreviousData,
  });
}

/** Todos os imóveis, para listas de escolha. */
export function useAllProperties() {
  return useQuery({ queryKey: [...listKey, "all"], queryFn: getProperties, staleTime: 60_000 });
}

export function useProperty(id: number) {
  return useQuery({ queryKey: detailKey(id), queryFn: () => getProperty(id), enabled: Number.isFinite(id), retry: retryUnlessMissing });
}

/** Só é pedido quando o separador "Oportunidades e operações" está aberto. */
export function usePropertyRelated(id: number, enabled = true) {
  return useQuery({ queryKey: [...detailKey(id), "related"], queryFn: () => getPropertyRelated(id), enabled: enabled && Number.isFinite(id), retry: retryUnlessMissing });
}

export function useUpdateProperty(id: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: PropertyInput) => updateProperty(id, input),
    onSuccess: (detail) => {
      client.setQueryData(detailKey(detail.id), detail);
      return Promise.all([client.invalidateQueries({ queryKey: listKey }), client.invalidateQueries({ queryKey: ["documentOwners", "property"] })]);
    },
  });
}
