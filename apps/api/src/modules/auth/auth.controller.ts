import type { Request, Response } from "express";
import { BadRequestError } from "../../lib/errors";
import { clearCookieOptions, SESSION_COOKIE, sessionCookieOptions } from "../../lib/session";
import { currentUser } from "../../middleware/auth.middleware";
import { requestContext as contextOf } from "../../middleware/tenant.middleware";
import {
  codeSchema,
  forgotPasswordSchema,
  loginSchema,
  recoveryCodeSchema,
  setPasswordSchema,
  type Portal,
} from "./auth.schema";
import * as authService from "./auth.service";

const sessionToken = (req: Request): string | undefined => req.cookies?.[SESSION_COOKIE];

function setSession(res: Response, token: string) {
  res.cookie(SESSION_COOKIE, token, sessionCookieOptions);
}

function parse<T>(schema: { safeParse(v: unknown): { success: true; data: T } | { success: false } }, body: unknown, message: string): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) throw new BadRequestError(message);
  return parsed.data;
}

const parseLogin = (body: unknown) =>
  parse(loginSchema, body, "Enter a valid email and password (min 8 characters).");

// Password step for either sign-in page. Without MFA it signs in (returns the user);
// with MFA it returns { step: "verify" | "setup" } and the code goes to /mfa/verify
async function signIn(req: Request, res: Response, portal: Portal) {
  const { token, ...result } = await authService.signIn(
    parseLogin(req.body),
    portal,
    contextOf(req),
    sessionToken(req)
  );
  setSession(res, token);
  res.json("user" in result ? result.user : result);
}

export const login = (req: Request, res: Response) => signIn(req, res, "staff");
export const itLogin = (req: Request, res: Response) => signIn(req, res, "it");

export async function verifyMfa(req: Request, res: Response) {
  const { code } = parse(codeSchema, req.body, "Enter the 6-digit code from your authenticator app.");
  const { token, user, recoveryCodes } = await authService.verifyMfa(sessionToken(req), code, contextOf(req));
  setSession(res, token);
  res.json({ ...user, ...(recoveryCodes ? { recoveryCodes } : {}) });
}

export async function recoverMfa(req: Request, res: Response) {
  const { code } = parse(recoveryCodeSchema, req.body, "Enter one of your recovery codes.");
  const { token, user, recoveryCodesLeft } = await authService.recoverMfa(
    sessionToken(req),
    code,
    contextOf(req)
  );
  setSession(res, token);
  res.json({ ...user, recoveryCodesLeft });
}

export async function logout(req: Request, res: Response) {
  await authService.signOut(sessionToken(req), contextOf(req));
  res.clearCookie(SESSION_COOKIE, clearCookieOptions);
  res.status(204).end();
}

export async function me(req: Request, res: Response) {
  res.json(await authService.getCurrentUser(currentUser(req).id));
}

export async function forgotPassword(req: Request, res: Response) {
  const { email } = parse(forgotPasswordSchema, req.body, "Enter a valid email address.");
  await authService.forgotPassword(email, contextOf(req));
  res.status(204).end();
}

export async function resetPassword(req: Request, res: Response) {
  const { token, password } = setPasswordSchema.parse(req.body);
  await authService.resetPassword(token, password, contextOf(req));
  res.clearCookie(SESSION_COOKIE, clearCookieOptions);
  res.status(204).end();
}

export async function acceptInvite(req: Request, res: Response) {
  const { token, password } = setPasswordSchema.parse(req.body);
  await authService.acceptInvite(token, password, contextOf(req));
  res.status(204).end();
}

// Account security (signed in)

export async function mfaStatus(req: Request, res: Response) {
  res.json(await authService.mfaStatus(currentUser(req).id));
}

export async function startMfaSetup(req: Request, res: Response) {
  res.json(await authService.startMfaSetup(currentUser(req).id, contextOf(req)));
}

export async function enableMfa(req: Request, res: Response) {
  const { code } = parse(codeSchema, req.body, "Enter the 6-digit code from your authenticator app.");
  res.json(await authService.enableMfa(currentUser(req).id, code, contextOf(req)));
}

export async function regenerateRecoveryCodes(req: Request, res: Response) {
  const { code } = parse(codeSchema, req.body, "Enter the 6-digit code from your authenticator app.");
  res.json(await authService.regenerateRecoveryCodes(currentUser(req).id, code, contextOf(req)));
}

export async function disableMfa(req: Request, res: Response) {
  const { code } = parse(codeSchema, req.body, "Enter the 6-digit code from your authenticator app.");
  await authService.disableMfa(currentUser(req).id, code, contextOf(req));
  res.status(204).end();
}
