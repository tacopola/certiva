import { useQuery } from "@tanstack/react-query";
import { api } from "@certiva/ui/api";

export interface TenantSettings {
  // Two-factor sign-in for users and viewers. Tenant admins always need it
  mfaPolicy: "optional" | "required";
  // Who gets reminders (null = every active tenant admin and user)
  employeeTeamId: number | null;
  companyTeamId: number | null;
}

export const settingsKey = ["settings"] as const;

export function useSettings() {
  return useQuery({ queryKey: settingsKey, queryFn: () => api<TenantSettings>("/settings") });
}

export function updateSettings(input: Partial<TenantSettings>) {
  return api<TenantSettings>("/settings", { method: "PATCH", body: input });
}
