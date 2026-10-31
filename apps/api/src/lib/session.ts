import jwt from "jsonwebtoken";
import type { CookieOptions } from "express";
import { env } from "../config/env";

export type Role = "admin" | "hr" | "it";

export const STAFF_ROLES: Role[] = ["admin", "hr"];

export interface SessionUser {
  id: number;
  email: string;
  role: Role;
}

// Who did an action (for the audit log)
export interface Actor extends SessionUser {
  ip?: string;
}

export const SESSION_COOKIE = "token";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export const sessionCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: "lax",
  maxAge: MAX_AGE_MS,
  path: "/",
};

// tid = the tenant the session belongs to. It's only valid on that tenant's host
export function signSessionToken(user: SessionUser, tenantId: number): string {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, tid: tenantId },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN } as jwt.SignOptions
  );
}

// Returns null if the token is missing, expired, invalid or from another tenant
export function verifySessionToken(
  token: string | undefined,
  tenantId: number
): SessionUser | null {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as Partial<SessionUser> & {
      purpose?: string;
      tid?: number;
    };
    // Only real sessions, not the 2FA token below
    if (typeof payload.id !== "number" || payload.purpose) return null;
    if (payload.tid !== tenantId) return null;
    return { id: payload.id, email: payload.email!, role: payload.role! };
  } catch {
    return null;
  }
}

// Short token between the password step and the 2FA code (5 min)
export const TWO_FACTOR_COOKIE = "two_factor";

export const twoFactorCookieOptions: CookieOptions = {
  ...sessionCookieOptions,
  maxAge: 5 * 60 * 1000,
};

export function signTwoFactorToken(userId: number, tenantId: number): string {
  return jwt.sign({ sub: String(userId), purpose: "two_factor", tid: tenantId }, env.JWT_SECRET, {
    expiresIn: "5m",
  });
}

export function verifyTwoFactorToken(token: string | undefined, tenantId: number): number | null {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as {
      sub?: string;
      purpose?: string;
      tid?: number;
    };
    return payload.purpose === "two_factor" && payload.tid === tenantId
      ? Number(payload.sub)
      : null;
  } catch {
    return null;
  }
}
