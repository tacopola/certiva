import { useQuery } from "@tanstack/react-query";
import { api } from "@certiva/ui/api";
import { SYSTEM_ROLES } from "@certiva/shared";
import type { Role } from "@/features/auth/api";

export interface UserAccount {
  id: number;
  name: string;
  email: string;
  role: Role;
  teamIds: number[];
  // invited = hasn't set a password from the invite email yet
  status: "invited" | "active" | "suspended";
  lastLoginAt: string | null;
  // Two-factor sign-in is set up
  totpEnabled: boolean;
  createdAt: string;
}

// No password: the user gets an email to choose their own
interface NewUserInput {
  name: string;
  email: string;
  role: Role;
  teamIds: number[];
}

export const STATUS_LABELS: Record<UserAccount["status"], string> = {
  invited: "Invited",
  active: "Active",
  suspended: "Deactivated",
};

export const ROLE_LABELS = Object.fromEntries(
  Object.entries(SYSTEM_ROLES).map(([key, r]) => [key, r.name])
) as Record<Role, string>;

export const ROLE_HINTS: Record<Role, string> = {
  tenant_admin: "Everything, plus users, teams, settings and the audit log",
  user: "Works with employees, records, equipment and procurement",
  viewer: "Dashboard totals only, with export",
};

export const usersKey = ["users"] as const;

export function useUsers() {
  return useQuery({ queryKey: usersKey, queryFn: () => api<UserAccount[]>("/users") });
}

// inviteSent: false if the email couldn't be sent ("Resend invite" tries again)
export function createUser(input: NewUserInput) {
  return api<UserAccount & { inviteSent: boolean }>("/users", { method: "POST", body: input });
}

export function resendInvite(id: number) {
  return api<{ inviteSent: boolean }>(`/users/${id}/resend-invite`, { method: "POST" });
}

// Emails the user a link to choose a new password; admins never see it
export function sendPasswordReset(id: number) {
  return api<{ sent: boolean }>(`/users/${id}/send-password-reset`, { method: "POST" });
}

export function updateUser(id: number, input: Partial<NewUserInput>) {
  return api<UserAccount>(`/users/${id}`, { method: "PATCH", body: input });
}

export function setUserActive(id: number, active: boolean) {
  return api<UserAccount>(`/users/${id}/${active ? "activate" : "deactivate"}`, { method: "POST" });
}

// Lost phone: they set up 2FA again at their next login
export function resetUserTwoFactor(id: number) {
  return api(`/users/${id}/reset-2fa`, { method: "POST" });
}

export function deleteUser(id: number) {
  return api(`/users/${id}`, { method: "DELETE" });
}
