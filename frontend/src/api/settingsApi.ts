import * as store from "./fixtures/settingsStore";
import { apiFetch } from "./client";

export interface SettingsUser {
  id: number;
  username: string;
  email: string;
  access_level: "owner" | "investor";
  last_login: string | null;
  contact: { id: number; name: string } | null;
}

export interface UsersPage {
  data: SettingsUser[];
  pagination: { page: number; per_page: number; total: number; pages: number; has_next: boolean; has_prev: boolean };
}

export interface LeadSource {
  id: number;
  name: string;
  isActive: boolean;
}

export interface PhaseSetting {
  id: number;
  name: string;
  position: number;
  maxDaysStalled: number;
}

export interface MovementCategory {
  id: number;
  name: string;
  direction: "Entrada" | "Saída";
}

export interface NewUser {
  username: string;
  contactId: number;
  password: string;
}

export interface UserUpdate {
  username?: string;
  password?: string;
  current_password?: string;
}

export interface LeadSourceInput {
  name?: string;
  isActive?: boolean;
}

export interface MovementCategoryInput {
  name: string;
  direction: MovementCategory["direction"];
}

export async function getUsers(params: { q?: string; page?: number; per_page?: number } = {}): Promise<UsersPage> {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.page) search.set("page", String(params.page));
  if (params.per_page) search.set("per_page", String(params.per_page));
  const suffix = search.toString();
  return apiFetch<UsersPage>(`/configs/users${suffix ? `?${suffix}` : ""}`);
}

export async function createUser(input: NewUser): Promise<SettingsUser> {
  return apiFetch<SettingsUser>("/configs/users", {
    method: "POST",
    body: JSON.stringify({ contact_id: input.contactId, username: input.username, password: input.password }),
  });
}

export async function updateUser(id: number, input: UserUpdate): Promise<SettingsUser> {
  const body = await apiFetch<{ user: SettingsUser }>(`/configs/users/${id}`, { method: "PATCH", body: JSON.stringify(input) });
  return body.user;
}

export async function deleteUser(id: number): Promise<void> {
  await apiFetch<void>(`/configs/users/${id}`, { method: "DELETE" });
}

export async function changePassword(id: number, input: { currentPassword: string; newPassword: string }): Promise<void> {
  await apiFetch<void>(`/configs/users/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ current_password: input.currentPassword, password: input.newPassword }),
  });
}

export async function getLeadSources(): Promise<LeadSource[]> {
  return store.listLeadSources();
}

export async function saveLeadSource(id: number | undefined, input: LeadSourceInput): Promise<LeadSource> {
  return store.saveLeadSource(id, input);
}

export async function getPhases(): Promise<PhaseSetting[]> {
  return store.listPhases();
}

export async function updatePhase(id: number, maxDaysStalled: number): Promise<PhaseSetting> {
  return store.editPhase(id, maxDaysStalled);
}

export async function getMovementCategories(): Promise<MovementCategory[]> {
  return store.listMovementCategories();
}

export async function saveMovementCategory(input: MovementCategoryInput): Promise<MovementCategory> {
  return store.addMovementCategory(input);
}
