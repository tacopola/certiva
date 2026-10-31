import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface TenantSettings {
  // Two-factor sign-in for admin and HR accounts. IT accounts always need it
  mfaPolicy: "optional" | "required";
}

export const settingsKey = ["settings"] as const;

export function useSettings() {
  return useQuery({ queryKey: settingsKey, queryFn: () => api<TenantSettings>("/settings") });
}

export function updateSettings(input: TenantSettings) {
  return api<TenantSettings>("/settings", { method: "PATCH", body: input });
}
