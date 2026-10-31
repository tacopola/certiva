import type { Request, Response } from "express";
import { BadRequestError, UnauthorizedError } from "../../lib/errors";
import {
  SESSION_COOKIE,
  sessionCookieOptions,
  signSessionToken,
  signTwoFactorToken,
  TWO_FACTOR_COOKIE,
  twoFactorCookieOptions,
  verifyTwoFactorToken,
  type SessionUser,
} from "../../lib/session";
import { currentUser } from "../../middleware/auth.middleware";
import { currentTenant } from "../../middleware/tenant.middleware";
import { loginSchema, twoFactorSchema } from "./auth.schema";
import * as authService from "./auth.service";

function parseLogin(body: unknown) {
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    throw new BadRequestError("Enter a valid email and password (min 8 characters).");
  }
  return parsed.data;
}

function startSession(req: Request, res: Response, user: SessionUser) {
  res.cookie(SESSION_COOKIE, signSessionToken(user, currentTenant(req).id), sessionCookieOptions);
}

const { maxAge: _maxAge, ...clearCookieOptions } = sessionCookieOptions;

// Main app login (admin, hr)
export async function login(req: Request, res: Response) {
  const user = await authService.verifyPassword(parseLogin(req.body), "staff", req.ip);
  const signedIn = await authService.completeSignIn(user, "staff", req.ip);
  startSession(req, res, signedIn);
  res.json(signedIn);
}

// IT login step 1: password
export async function itLogin(req: Request, res: Response) {
  const user = await authService.verifyPassword(parseLogin(req.body), "it", req.ip);
  const next = await authService.startTwoFactor(user);
  res.cookie(
    TWO_FACTOR_COOKIE,
    signTwoFactorToken(user.id, currentTenant(req).id),
    twoFactorCookieOptions
  );
  res.json(next);
}

// IT login step 2: 2FA code
export async function itVerify(req: Request, res: Response) {
  const userId = verifyTwoFactorToken(req.cookies?.[TWO_FACTOR_COOKIE], currentTenant(req).id);
  if (!userId) throw new UnauthorizedError("Your sign-in expired. Enter your password again.");
  const parsed = twoFactorSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new BadRequestError("Enter the 6-digit code from your authenticator app.");
  }
  const signedIn = await authService.verifyTwoFactor(userId, parsed.data.code, req.ip);
  res.clearCookie(TWO_FACTOR_COOKIE, clearCookieOptions);
  startSession(req, res, signedIn);
  res.json(signedIn);
}

export function logout(_req: Request, res: Response) {
  res.clearCookie(SESSION_COOKIE, clearCookieOptions);
  res.status(204).end();
}

export async function me(req: Request, res: Response) {
  res.json(await authService.getCurrentUser(currentUser(req).id));
}
