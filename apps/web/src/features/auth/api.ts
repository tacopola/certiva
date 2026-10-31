import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";

export type Role = "admin" | "hr" | "it";

export interface CurrentUser {
  id: number;
  name: string;
  email: string;
  role: Role;
}

// After the IT password: enter the code, or scan the QR first
export type TwoFactorStep = { step: "verify" } | { step: "setup"; qr: string; secret: string };

export const currentUserKey = ["auth", "me"] as const;

// Logged-in user, or null
export function useCurrentUser() {
  return useQuery({
    queryKey: currentUserKey,
    queryFn: async () => {
      try {
        return await api<CurrentUser>("/auth/me");
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null;
        throw err;
      }
    },
    staleTime: Infinity,
    retry: false,
  });
}

// Logged-in user inside AppLayout (always there)
export function useSessionUser(): CurrentUser {
  const { data } = useCurrentUser();
  if (!data) throw new Error("useSessionUser used outside the authenticated layout");
  return data;
}

export function useAuthActions() {
  const queryClient = useQueryClient();
  return {
    // Main app login (admin, hr)
    async login(email: string, password: string) {
      const user = await api<CurrentUser>("/auth/login", {
        method: "POST",
        body: { email, password },
      });
      // Drop anything cached from the previous user
      queryClient.clear();
      queryClient.setQueryData(currentUserKey, user);
    },
    // IT login step 1. Step 2 is verifyItCode
    itLogin(email: string, password: string) {
      return api<TwoFactorStep>("/auth/it-login", { method: "POST", body: { email, password } });
    },
    async verifyItCode(code: string) {
      const user = await api<CurrentUser>("/auth/it-login/verify", {
        method: "POST",
        body: { code },
      });
      queryClient.clear();
      queryClient.setQueryData(currentUserKey, user);
    },
    async logout() {
      await api("/auth/logout", { method: "POST" });
      queryClient.clear();
      queryClient.setQueryData(currentUserKey, null);
    },
  };
}
