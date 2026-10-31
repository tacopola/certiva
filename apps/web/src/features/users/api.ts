import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Role } from "@/features/auth/api";

export interface UserAccount {
  id: number;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  lastLoginAt: string | null;
  // IT accounts: 2FA is set up
  totpEnabled: boolean;
  createdAt: string;
}

interface NewUserInput {
  name: string;
  email: string;
  role: Role;
  password: string;
}

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Admin (Administrative)",
  hr: "HR",
  it: "IT",
};

export const usersKey = ["users"] as const;

export function useUsers() {
  return useQuery({ queryKey: usersKey, queryFn: () => api<UserAccount[]>("/users") });
}

export function createUser(input: NewUserInput) {
  return api<UserAccount>("/users", { method: "POST", body: input });
}

export function updateUser(id: number, input: { name: string; email: string; role: Role }) {
  return api<UserAccount>(`/users/${id}`, { method: "PATCH", body: input });
}

export function setUserActive(id: number, active: boolean) {
  return api<UserAccount>(`/users/${id}/${active ? "activate" : "deactivate"}`, { method: "POST" });
}

export function resetUserPassword(id: number, password: string) {
  return api(`/users/${id}/reset-password`, { method: "POST", body: { password } });
}

// Lost phone: they set up 2FA again at their next login
export function resetUserTwoFactor(id: number) {
  return api(`/users/${id}/reset-2fa`, { method: "POST" });
}

export function deleteUser(id: number) {
  return api(`/users/${id}`, { method: "DELETE" });
}

// Random 12-character password without look-alike characters
export function generatePassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(12));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}
