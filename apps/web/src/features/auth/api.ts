import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Permission, RoleKey } from "@certiva/shared";
import { api, ApiError } from "@certiva/ui/api";

export type Role = RoleKey;

export interface CurrentUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  // Only hides what you can't do; the API is what checks
  permissions: Permission[];
}

export const can = (user: CurrentUser, permission: Permission) => user.permissions.includes(permission);

// After the password, when the account uses MFA: enter the code, or scan the QR first
export type TwoFactorStep = { step: "verify" } | { step: "setup"; qr: string; secret: string };

// The password step either signs in or asks for the MFA step
export type SignInResult = CurrentUser | TwoFactorStep;
export const needsMfa = (r: SignInResult): r is TwoFactorStep => "step" in r;

// MFA step done. recoveryCodes only right after setup (shown once)
export type VerifiedUser = CurrentUser & { recoveryCodes?: string[]; recoveryCodesLeft?: number };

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
  function signedIn(user: CurrentUser) {
    // Drop anything cached from the previous user
    queryClient.clear();
    queryClient.setQueryData(currentUserKey, user);
  }
  async function passwordStep(path: string, email: string, password: string) {
    const result = await api<SignInResult>(path, { method: "POST", body: { email, password } });
    if (!needsMfa(result)) signedIn(result);
    return result;
  }
  return {
    // Password first
    login: (email: string, password: string) => passwordStep("/auth/login", email, password),
    // Then the authenticator code, or a recovery code. The caller calls finish()
    // once any recovery codes have been shown
    verifyCode: (code: string) => api<VerifiedUser>("/auth/mfa/verify", { method: "POST", body: { code } }),
    recoverWithCode: (code: string) =>
      api<VerifiedUser>("/auth/mfa/recover", { method: "POST", body: { code } }),
    finish: (user: CurrentUser) => signedIn(user),
    async logout() {
      await api("/auth/logout", { method: "POST" });
      queryClient.clear();
      queryClient.setQueryData(currentUserKey, null);
    },
  };
}

// Emailed links (no session needed)
export const forgotPassword = (email: string) =>
  api("/auth/password/forgot", { method: "POST", body: { email } });
export const resetPassword = (token: string, password: string) =>
  api("/auth/password/reset", { method: "POST", body: { token, password } });
export const acceptInvite = (token: string, password: string) =>
  api("/auth/invite/accept", { method: "POST", body: { token, password } });

// Account security (signed in)
export interface MfaStatus {
  enabled: boolean;
  required: boolean;
  recoveryCodesLeft: number;
}
export const mfaStatusKey = ["auth", "mfa"] as const;
export function useMfaStatus() {
  return useQuery({ queryKey: mfaStatusKey, queryFn: () => api<MfaStatus>("/auth/mfa") });
}
export const startMfaSetup = () => api<{ qr: string; secret: string }>("/auth/mfa/setup", { method: "POST" });
export const enableMfa = (code: string) =>
  api<{ recoveryCodes: string[] }>("/auth/mfa/enable", { method: "POST", body: { code } });
export const regenerateRecoveryCodes = (code: string) =>
  api<{ recoveryCodes: string[] }>("/auth/mfa/recovery-codes", { method: "POST", body: { code } });
export const disableMfa = (code: string) => api("/auth/mfa/disable", { method: "POST", body: { code } });
