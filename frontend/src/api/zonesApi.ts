import { apiFetch } from "./client";

export interface Zone {
  id: number;
  name: string;
}

export function listZones(): Promise<Zone[]> {
  return apiFetch<Zone[]>("/zones/");
}
