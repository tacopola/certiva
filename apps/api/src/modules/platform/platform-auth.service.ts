import { ForbiddenError, UnauthorizedError } from "../../lib/errors";
import { isLocked, lockMinutesAfter } from "../../lib/lockout";
import { checkPassword, hashPassword } from "../../lib/passwords";
import { ABSOLUTE_TIMEOUT_MS, hashToken, IDLE_TIMEOUT_MS, MFA_PENDING_MS, newToken } from "../../lib/session";
import { decryptSecret, encryptSecret, enrolmentQr, newSecret, verifyCode } from "../../lib/totp";
import * as platformRepository from "./platform.repository";
import type { PlatformAdmin } from "./platform.repository";

// Service admin sign-in on the admin host (target §5.8): the same mechanisms as
// tenant users, but MFA is always required. No self-service reset: the
// platform-admin CLI resets a password or 2FA

export interface PlatformContext {
  ip?: string;
  userAgent?: string;
}

// Who did an admin action
export interface AdminActor {
  id: number;
  email: string;
  ip?: string;
}

const MAX_MFA_ATTEMPTS = 5;
const TOUCH_EVERY_MS = 5 * 60 * 1000;
const INVALID_LOGIN = "Invalid email or password";
const SIGN_IN_EXPIRED = "Your sign-in expired. Enter your password again.";

export const publicAdmin = (a: PlatformAdmin) => ({ id: a.id, name: a.name, email: a.email });

export async function audit(
  actor: AdminActor | null,
  entry: { action: string; summary: string; tenantId?: number; entityType?: string; entityId?: number },
  actorEmail?: string
) {
  await platformRepository.insertAudit({
    ...entry,
    actorId: actor?.id ?? null,
    actorEmail: actor?.email ?? actorEmail ?? null,
    ipAddress: actor?.ip ?? null,
  });
}

const actorOf = (admin: PlatformAdmin, ctx: PlatformContext): AdminActor => ({
  id: admin.id,
  email: admin.email,
  ip: ctx.ip,
});

async function recordFailure(admin: PlatformAdmin, ctx: PlatformContext, what: string) {
  const failures = admin.failedLoginCount + 1;
  const lockMinutes = lockMinutesAfter(failures);
  await platformRepository.updateAdmin(admin.id, {
    failedLoginCount: failures,
    ...(lockMinutes ? { lockedUntil: new Date(Date.now() + lockMinutes * 60_000) } : {}),
  });
  await audit(actorOf(admin, ctx), {
    action: lockMinutes ? "auth.locked" : "auth.login_failed",
    summary: lockMinutes
      ? `${admin.email} locked for ${lockMinutes} minutes after ${failures} failures`
      : `Wrong ${what} for ${admin.email}`,
  });
}

export type SignInStep = { step: "verify" } | { step: "setup"; secret: string; qr: string };

// Password step. Always continues to the MFA step (setup the first time)
export async function signIn(
  { email, password }: { email: string; password: string },
  ctx: PlatformContext,
  currentToken?: string
): Promise<SignInStep & { token: string }> {
  if (currentToken) await platformRepository.deleteSession(hashToken(currentToken));
  const admin = await platformRepository.findAdminByEmail(email);
  const locked = admin ? isLocked(admin) : false;
  const { ok, needsRehash } = await checkPassword(locked ? null : admin?.passwordHash, password);
  if (!admin || !ok || !admin.active) {
    if (admin && !locked && !ok) await recordFailure(admin, ctx, "password");
    else await audit(null, { action: "auth.login_failed", summary: `Failed admin sign-in for ${email}` }, email);
    throw new UnauthorizedError(INVALID_LOGIN);
  }
  if (needsRehash) await platformRepository.updateAdmin(admin.id, { passwordHash: await hashPassword(password) });

  let secret = admin.totpSecret ? decryptSecret(admin.totpSecret, "platform") : null;
  if (admin.totpEnabled && !secret) {
    throw new ForbiddenError("Your two-factor setup can't be read. Reset it with the platform-admin CLI.");
  }
  const token = newToken();
  await platformRepository.createSession({
    idHash: hashToken(token),
    adminId: admin.id,
    mfaPending: true,
    expiresAt: new Date(Date.now() + MFA_PENDING_MS),
    ip: ctx.ip,
    userAgent: ctx.userAgent?.slice(0, 255),
  });
  if (admin.totpEnabled) return { token, step: "verify" };
  if (!secret) {
    secret = newSecret();
    await platformRepository.updateAdmin(admin.id, { totpSecret: encryptSecret(secret, "platform"), mfaLastStep: null });
  }
  return { token, step: "setup", secret, qr: await enrolmentQr(secret, admin.email, "Service admin") };
}

// MFA step: a valid, unused code finishes sign-in (and setup, the first time)
export async function verifyMfa(token: string | undefined, code: string, ctx: PlatformContext) {
  const session = token ? await platformRepository.findSession(hashToken(token)) : undefined;
  if (!session?.mfaPending || session.expiresAt <= new Date()) throw new UnauthorizedError(SIGN_IN_EXPIRED);
  const admin = await platformRepository.findAdmin(session.adminId);
  if (!admin?.active || isLocked(admin)) {
    await platformRepository.deleteSession(session.idHash);
    throw new UnauthorizedError(SIGN_IN_EXPIRED);
  }
  const secret = admin.totpSecret ? decryptSecret(admin.totpSecret, "platform") : null;
  const step = secret ? verifyCode(secret, code) : null;
  if (step === null || (admin.mfaLastStep !== null && step <= admin.mfaLastStep)) {
    await recordFailure(admin, ctx, "2FA code");
    if ((await platformRepository.addMfaAttempt(session.idHash)) >= MAX_MFA_ATTEMPTS) {
      await platformRepository.deleteSession(session.idHash);
    }
    throw new UnauthorizedError("That code is not valid. Check your authenticator app.");
  }

  const now = new Date();
  await platformRepository.updateAdmin(admin.id, {
    mfaLastStep: step,
    totpEnabled: true,
    lastLoginAt: now,
    failedLoginCount: 0,
    lockedUntil: null,
  });
  await platformRepository.deleteSession(session.idHash);
  const newSessionToken = newToken();
  await platformRepository.createSession({
    idHash: hashToken(newSessionToken),
    adminId: admin.id,
    expiresAt: new Date(now.getTime() + ABSOLUTE_TIMEOUT_MS),
    ip: ctx.ip,
    userAgent: ctx.userAgent?.slice(0, 255),
  });
  await audit(actorOf(admin, ctx), {
    action: admin.totpEnabled ? "auth.login" : "auth.2fa_enrolled",
    summary: `${admin.email} signed in${admin.totpEnabled ? "" : " and set up two-factor sign-in"}`,
  });
  return { token: newSessionToken, admin: publicAdmin(admin) };
}

// The signed-in admin, or null (unknown, expired, idle, MFA unfinished, deactivated)
export async function sessionAdmin(token: string | undefined) {
  if (!token) return null;
  const idHash = hashToken(token);
  const session = await platformRepository.findSession(idHash);
  if (!session || session.mfaPending) return null;
  const now = Date.now();
  if (session.expiresAt.getTime() <= now || session.lastSeenAt.getTime() < now - IDLE_TIMEOUT_MS) {
    await platformRepository.deleteSession(idHash);
    return null;
  }
  const admin = await platformRepository.findAdmin(session.adminId);
  if (!admin?.active) return null;
  if (now - session.lastSeenAt.getTime() > TOUCH_EVERY_MS) {
    await platformRepository.touchSession(idHash, new Date(now));
  }
  return publicAdmin(admin);
}

export async function signOut(token: string | undefined, ctx: PlatformContext) {
  if (!token) return;
  const session = await platformRepository.findSession(hashToken(token));
  if (!session) return;
  await platformRepository.deleteSession(session.idHash);
  const admin = await platformRepository.findAdmin(session.adminId);
  if (admin && !session.mfaPending) {
    await audit(actorOf(admin, ctx), { action: "auth.logout", summary: `${admin.email} signed out` });
  }
}
