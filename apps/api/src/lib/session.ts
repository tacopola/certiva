import crypto from "node:crypto";
import type { CookieOptions } from "express";
import type { Permission, RoleKey } from "@certiva/shared";
import { env } from "../config/env";

export interface SessionUser {
  id: number;
  email: string;
  role: RoleKey;
  permissions: readonly Permission[];
}

// Who did an action (for the audit log). platform: a service admin acting in a tenant
export interface Actor {
  id: number;
  email: string;
  ip?: string;
  platform?: boolean;
}

// Signed out after 12 hours without a request, and after 7 days regardless
export const IDLE_TIMEOUT_MS = 12 * 60 * 60 * 1000;
export const ABSOLUTE_TIMEOUT_MS = 7 * 24 * 60 * 60 * 1000;
// Between the password and the MFA code
export const MFA_PENDING_MS = 5 * 60 * 1000;

// __Host- pins the cookie to this exact host (no Domain, Path=/, Secure), so it
// never reaches another tenant's subdomain. Browsers only accept it over HTTPS,
// so local http development uses the plain name
export const SESSION_COOKIE = env.COOKIE_SECURE ? "__Host-certiva_session" : "certiva_session";

// Service admins (admin host only): its own table and cookie
export const ADMIN_SESSION_COOKIE = env.COOKIE_SECURE ? "__Host-certiva_admin" : "certiva_admin";

export const sessionCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: "lax",
  path: "/",
  maxAge: ABSOLUTE_TIMEOUT_MS,
};

export const { maxAge: _maxAge, ...clearCookieOptions } = sessionCookieOptions;

// Random token for a cookie or emailed link. Only its hash is stored
export function newToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}
