import { useQuery } from "@tanstack/react-query";
import type { RoleKey } from "@certiva/shared";
import { api, ApiError } from "@certiva/ui/api";

export interface Admin {
  id: number;
  name: string;
  email: string;
}

export interface Tenant {
  id: number;
  name: string;
  subdomain: string;
  status: "active" | "suspended";
  createdAt: string;
}

export interface TenantUser {
  id: number;
  name: string;
  email: string;
  role: RoleKey;
  status: "invited" | "active" | "suspended";
  totpEnabled: boolean;
  lastLoginAt: string | null;
}

export interface AuditEntry {
  id: number;
  actorEmail: string | null;
  action: string;
  tenantId: number | null;
  summary: string;
  ipAddress: string | null;
  createdAt: string;
}

export type SignInStep = { step: "verify" } | { step: "setup"; secret: string; qr: string };

export const meKey = ["me"] as const;

// The signed-in service admin, or null
export function useMe() {
  return useQuery({
    queryKey: meKey,
    queryFn: async () => {
      try {
        return await api<Admin>("/auth/me");
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null;
        throw err;
      }
    },
    staleTime: Infinity,
    retry: false,
  });
}

export const useTenants = () => useQuery({ queryKey: ["tenants"], queryFn: () => api<Tenant[]>("/tenants") });

export const useTenant = (id: number) =>
  useQuery({ queryKey: ["tenants", id], queryFn: () => api<Tenant>(`/tenants/${id}`) });

export const useTenantUsers = (id: number) =>
  useQuery({ queryKey: ["tenants", id, "users"], queryFn: () => api<TenantUser[]>(`/tenants/${id}/users`) });

export const useAudit = () =>
  useQuery({
    queryKey: ["audit"],
    queryFn: () => api<{ entries: AuditEntry[]; total: number }>("/audit-logs?limit=200"),
  });
