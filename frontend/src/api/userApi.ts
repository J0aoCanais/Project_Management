import { apiFetch } from "./client";

export interface CurrentUser {
  id: number;
  username: string;
  email: string;
  access_level: "owner" | "investor";
}

interface ApiSession {
  id: number;
  email: string;
  access_level: "owner" | "investor";
}

interface ApiProfile {
  username: string;
  email: string;
  access_level: "owner" | "investor";
}

export async function getCurrentUser(): Promise<CurrentUser> {
  const [session, profile] = await Promise.all([
    apiFetch<ApiSession>("/me"),
    apiFetch<ApiProfile>("/configs/user"),
  ]);
  return { id: session.id, username: profile.username, email: profile.email, access_level: profile.access_level };
}
