import crypto from "node:crypto";
import { BadRequestError, ConflictError, ForbiddenError, UnauthorizedError } from "../../lib/errors";
import { checkPassword, hashPassword } from "../../lib/passwords";
import {
  ABSOLUTE_TIMEOUT_MS,
  hashToken,
  IDLE_TIMEOUT_MS,
  MFA_PENDING_MS,
  newToken,
  STAFF_ROLES,
  type SessionUser,
} from "../../lib/session";
import { tenantUrl } from "../../lib/tenant-host";
import { decryptSecret, encryptSecret, enrolmentQr, newSecret, verifyCode } from "../../lib/totp";
import * as auditService from "../audit/audit.service";
import * as authEmails from "../notifications/auth-emails";
import * as settingsRepository from "../settings/settings.repository";
import type { Tenant } from "../tenants/tenant.repository";
import * as userRepository from "../users/user.repository";
import * as authRepository from "./auth.repository";
import type { LoginInput, Portal } from "./auth.schema";

export interface RequestContext {
  tenant: Tenant;
  ip?: string;
  userAgent?: string;
}

type UserRow = NonNullable<Awaited<ReturnType<typeof userRepository.findByIdWithSecret>>>;

// Every 5 consecutive failures (password or MFA code) lock the account:
// 15 minutes, doubling each time, at most 24 hours. A success resets the count
const LOCK_AFTER = 5;
const MAX_LOCK_MINUTES = 24 * 60;
// Wrong codes allowed on one half-finished sign-in before the password is needed again
const MAX_MFA_ATTEMPTS = 5;
// Refreshing last_seen_at on every request would be a write per request
const TOUCH_EVERY_MS = 5 * 60 * 1000;
const RESET_TTL_MS = 30 * 60 * 1000;
const INVITE_TTL_MS = 72 * 60 * 60 * 1000;
// One reset email per account per minute
const RESET_COOLDOWN_MS = 60 * 1000;
const RECOVERY_CODES = 10;

const INVALID_LOGIN = "Invalid email or password";
const SIGN_IN_EXPIRED = "Your sign-in expired. Enter your password again.";
const INVALID_CODE = "That code is not valid. Check your authenticator app.";
const UNREADABLE_2FA =
  "Your two-factor setup can no longer be read. Ask another IT account to reset your 2FA, or run: pnpm --filter @certiva/api reset-2fa -- <tenant> your-email";

export const publicUser = (u: { id: number; name: string; email: string; role: SessionUser["role"] }) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
});

const actorOf = (user: UserRow, ctx: RequestContext) => ({
  id: user.id,
  email: user.email,
  role: user.role,
  ip: ctx.ip,
});

const link = (ctx: RequestContext, path: string) => `${tenantUrl(ctx.tenant.subdomain)}${path}`;

// IT accounts always need MFA; admin and HR when the tenant requires it
async function mfaRequired(user: { role: SessionUser["role"] }) {
  return user.role === "it" || (await settingsRepository.get()).mfaPolicy === "required";
}

function readSecret(user: UserRow, ctx: RequestContext): string | null {
  return user.totpSecret ? decryptSecret(user.totpSecret, ctx.tenant.id) : null;
}

async function recordFailure(user: UserRow, ctx: RequestContext) {
  const failures = user.failedLoginCount + 1;
  const lockMinutes =
    failures % LOCK_AFTER === 0
      ? Math.min(15 * 2 ** (failures / LOCK_AFTER - 1), MAX_LOCK_MINUTES)
      : 0;
  await userRepository.update(user.id, {
    failedLoginCount: failures,
    ...(lockMinutes ? { lockedUntil: new Date(Date.now() + lockMinutes * 60_000) } : {}),
  });
  if (lockMinutes) {
    await auditService.record(actorOf(user, ctx), {
      action: "auth.locked",
      entityType: "user",
      entityId: user.id,
      summary: `${user.email} locked for ${lockMinutes} minutes after ${failures} failed sign-ins`,
    });
    void authEmails.sendAccountLocked(user.email, ctx.tenant.name, lockMinutes, link(ctx, "/forgot-password"));
  }
}

const isLocked = (user: UserRow) => Boolean(user.lockedUntil && user.lockedUntil > new Date());

// Step 1 for both sign-in pages: the password, the account, the lock and the portal
async function verifyPassword({ email, password }: LoginInput, portal: Portal, ctx: RequestContext) {
  const user = await userRepository.findByEmailWithPassword(email);
  // A locked account gets the same answer as a wrong password (and takes as long)
  const locked = user ? isLocked(user) : false;
  const { ok, needsRehash } = await checkPassword(locked ? null : user?.passwordHash, password);
  if (!user || !ok) {
    if (user && !locked) await recordFailure(user, ctx);
    await auditService.record(
      user ? actorOf(user, ctx) : null,
      {
        action: locked ? "auth.login_locked" : "auth.login_failed",
        entityType: user ? "user" : undefined,
        entityId: user?.id,
        summary: `${locked ? "Locked-out" : "Failed"} ${portal} sign-in for ${email}`,
      },
      email
    );
    throw new UnauthorizedError(INVALID_LOGIN);
  }
  if (user.status !== "active") {
    await auditService.record(actorOf(user, ctx), {
      action: "auth.login_blocked",
      entityType: "user",
      entityId: user.id,
      summary: `Blocked sign-in for deactivated account ${email}`,
    });
    throw new ForbiddenError("This account has been deactivated. Contact IT.");
  }
  if (portal === "it" && user.role !== "it") {
    throw new ForbiddenError("This sign-in page is for IT accounts only.");
  }
  if (portal === "staff" && !STAFF_ROLES.includes(user.role)) {
    throw new ForbiddenError("IT accounts sign in at /it/login.");
  }
  // Accounts from the pilot app still have bcrypt hashes: replace on first sign-in
  if (needsRehash) await userRepository.update(user.id, { passwordHash: await hashPassword(password) });
  return user;
}

// Last step: a full session. Returns the cookie token
async function completeSignIn(user: UserRow, ctx: RequestContext) {
  const now = new Date();
  await userRepository.update(user.id, { lastLoginAt: now, failedLoginCount: 0, lockedUntil: null });
  await authRepository.deleteExpiredSessions(user.id, now);
  const token = newToken();
  await authRepository.createSession({
    idHash: hashToken(token),
    userId: user.id,
    expiresAt: new Date(now.getTime() + ABSOLUTE_TIMEOUT_MS),
    ip: ctx.ip,
    userAgent: ctx.userAgent?.slice(0, 255),
  });
  await auditService.record(actorOf(user, ctx), {
    action: "auth.login",
    entityType: "user",
    entityId: user.id,
    summary: `${user.email} signed in to the ${user.role === "it" ? "IT portal" : "app"}`,
  });
  return { token, user: publicUser(user) };
}

export type SignInResult =
  | { token: string; user: ReturnType<typeof publicUser> }
  | { token: string; step: "verify" }
  | { token: string; step: "setup"; secret: string; qr: string };

// Password step. With MFA, the returned token is a pending session that can only finish sign-in
export async function signIn(
  input: LoginInput,
  portal: Portal,
  ctx: RequestContext,
  currentToken?: string
): Promise<SignInResult> {
  if (currentToken) await authRepository.deleteSession(hashToken(currentToken));
  const user = await verifyPassword(input, portal, ctx);
  if (!user.totpEnabled && !(await mfaRequired(user))) return completeSignIn(user, ctx);

  let secret = readSecret(user, ctx);
  if (user.totpEnabled && !secret) throw new ForbiddenError(UNREADABLE_2FA);
  const token = newToken();
  await authRepository.createSession({
    idHash: hashToken(token),
    userId: user.id,
    mfaPending: true,
    expiresAt: new Date(Date.now() + MFA_PENDING_MS),
    ip: ctx.ip,
    userAgent: ctx.userAgent?.slice(0, 255),
  });
  if (user.totpEnabled) return { token, step: "verify" };

  // Not set up yet: reuse the half-finished secret or make a new one
  if (!secret) {
    secret = newSecret();
    await userRepository.update(user.id, { totpSecret: encryptSecret(secret, ctx.tenant.id), mfaLastStep: null });
  }
  return { token, step: "setup", secret, qr: await enrolmentQr(secret, user.email, ctx.tenant.name) };
}

async function pendingSignIn(token: string | undefined) {
  const session = token ? await authRepository.findSession(hashToken(token)) : undefined;
  if (!session?.mfaPending || session.expiresAt <= new Date()) throw new UnauthorizedError(SIGN_IN_EXPIRED);
  const user = await userRepository.findByIdWithSecret(session.userId);
  if (!user || user.status !== "active") throw new UnauthorizedError(SIGN_IN_EXPIRED);
  if (isLocked(user)) {
    await authRepository.deleteSession(session.idHash);
    throw new UnauthorizedError("Too many failed attempts. Try again later.");
  }
  return { session, user };
}

async function mfaFailure(
  pending: Awaited<ReturnType<typeof pendingSignIn>>,
  ctx: RequestContext,
  what: string
) {
  await recordFailure(pending.user, ctx);
  if ((await authRepository.addMfaAttempt(pending.session.idHash)) >= MAX_MFA_ATTEMPTS) {
    await authRepository.deleteSession(pending.session.idHash);
  }
  await auditService.record(actorOf(pending.user, ctx), {
    action: "auth.2fa_failed",
    entityType: "user",
    entityId: pending.user.id,
    summary: `Wrong ${what} for ${pending.user.email}`,
  });
}

// The code's time step if it's valid and newer than the last one used
function acceptCode(user: UserRow, secret: string, code: string): number | null {
  const step = verifyCode(secret, code);
  if (step === null || (user.mfaLastStep !== null && step <= user.mfaLastStep)) return null;
  return step;
}

const RECOVERY_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
const normalizeRecoveryCode = (code: string) => code.toLowerCase().replace(/[^a-z0-9]/g, "");

// 10 characters from 31 (about 50 bits each), shown once as xxxxx-xxxxx
async function issueRecoveryCodes(userId: number): Promise<string[]> {
  const codes = Array.from({ length: RECOVERY_CODES }, () => {
    const raw = Array.from({ length: 10 }, () => RECOVERY_ALPHABET[crypto.randomInt(RECOVERY_ALPHABET.length)]).join("");
    return `${raw.slice(0, 5)}-${raw.slice(5)}`;
  });
  await authRepository.replaceRecoveryCodes(
    userId,
    codes.map((c) => hashToken(normalizeRecoveryCode(c)))
  );
  return codes;
}

// MFA step with an authenticator code. A first successful code finishes setup
// and returns the recovery codes (shown once)
export async function verifyMfa(token: string | undefined, code: string, ctx: RequestContext) {
  const pending = await pendingSignIn(token);
  const { user } = pending;
  const secret = readSecret(user, ctx);
  if (!secret) throw new ForbiddenError(UNREADABLE_2FA);
  const step = acceptCode(user, secret, code);
  if (step === null) {
    await mfaFailure(pending, ctx, "2FA code");
    throw new UnauthorizedError(INVALID_CODE);
  }
  await userRepository.update(user.id, { mfaLastStep: step, totpEnabled: true });
  let recoveryCodes: string[] | undefined;
  if (!user.totpEnabled) {
    recoveryCodes = await issueRecoveryCodes(user.id);
    await auditService.record(actorOf(user, ctx), {
      action: "auth.2fa_enrolled",
      entityType: "user",
      entityId: user.id,
      summary: `${user.email} set up two-factor sign-in`,
    });
  }
  await authRepository.deleteSession(pending.session.idHash);
  return { ...(await completeSignIn(user, ctx)), recoveryCodes };
}

// MFA step with a recovery code (lost phone). Each code works once
export async function recoverMfa(token: string | undefined, code: string, ctx: RequestContext) {
  const pending = await pendingSignIn(token);
  const { user } = pending;
  if (!user.totpEnabled) throw new BadRequestError("Set up two-factor sign-in first.");
  const used = await authRepository.useRecoveryCode(
    user.id,
    hashToken(normalizeRecoveryCode(code)),
    new Date()
  );
  if (!used) {
    await mfaFailure(pending, ctx, "recovery code");
    throw new UnauthorizedError("That recovery code is not valid or was already used.");
  }
  await auditService.record(actorOf(user, ctx), {
    action: "auth.recovery_code_used",
    entityType: "user",
    entityId: user.id,
    summary: `${user.email} signed in with a recovery code`,
  });
  await authRepository.deleteSession(pending.session.idHash);
  const result = await completeSignIn(user, ctx);
  return { ...result, recoveryCodesLeft: await authRepository.countUnusedRecoveryCodes(user.id) };
}

// The session's user, or null (unknown, expired, idle too long, MFA unfinished, account inactive)
export async function sessionUser(token: string | undefined): Promise<SessionUser | null> {
  if (!token) return null;
  const idHash = hashToken(token);
  const session = await authRepository.findSession(idHash);
  if (!session || session.mfaPending) return null;
  const now = Date.now();
  if (session.expiresAt.getTime() <= now || session.lastSeenAt.getTime() < now - IDLE_TIMEOUT_MS) {
    await authRepository.deleteSession(idHash);
    return null;
  }
  const user = await userRepository.findById(session.userId);
  if (!user || user.status !== "active") return null;
  if (now - session.lastSeenAt.getTime() > TOUCH_EVERY_MS) {
    await authRepository.touchSession(idHash, new Date(now));
  }
  return { id: user.id, email: user.email, role: user.role };
}

export async function signOut(token: string | undefined, ctx: RequestContext) {
  if (!token) return;
  const idHash = hashToken(token);
  const session = await authRepository.findSession(idHash);
  if (!session) return;
  await authRepository.deleteSession(idHash);
  const user = await userRepository.findByIdWithSecret(session.userId);
  if (user && !session.mfaPending) {
    await auditService.record(actorOf(user, ctx), {
      action: "auth.logout",
      entityType: "user",
      entityId: user.id,
      summary: `${user.email} signed out`,
    });
  }
}

// Look the user up fresh so name changes show right away
export async function getCurrentUser(id: number) {
  const user = await userRepository.findById(id);
  if (!user || user.status !== "active") throw new UnauthorizedError();
  return publicUser(user);
}

// Emailed links

async function issueLink(
  user: { id: number },
  purpose: "password_reset" | "invite",
  ctx: RequestContext
): Promise<string> {
  const token = newToken();
  const ttl = purpose === "invite" ? INVITE_TTL_MS : RESET_TTL_MS;
  await authRepository.replaceToken(user.id, purpose, hashToken(token), new Date(Date.now() + ttl));
  return link(ctx, `/${purpose === "invite" ? "accept-invite" : "reset-password"}?token=${token}`);
}

// Returns whether the email went out
export async function sendInvite(user: { id: number; email: string }, ctx: RequestContext) {
  return authEmails.sendInvite(user.email, ctx.tenant.name, await issueLink(user, "invite", ctx));
}

export async function sendPasswordReset(user: { id: number; email: string }, ctx: RequestContext) {
  return authEmails.sendPasswordReset(user.email, ctx.tenant.name, await issueLink(user, "password_reset", ctx));
}

// "Forgot password": the same answer whether or not the account exists. The email is
// sent without waiting, so the response time doesn't give it away either
export async function forgotPassword(email: string, ctx: RequestContext) {
  const user = await userRepository.findByEmail(email);
  if (!user || user.status !== "active") return;
  const last = await authRepository.latestTokenCreatedAt(user.id, "password_reset");
  if (last && Date.now() - last.getTime() < RESET_COOLDOWN_MS) return;
  const resetLink = await issueLink(user, "password_reset", ctx);
  void authEmails.sendPasswordReset(user.email, ctx.tenant.name, resetLink);
  await auditService.record(null, {
    action: "auth.password_reset_requested",
    entityType: "user",
    entityId: user.id,
    summary: `Password reset requested for ${user.email}`,
  }, user.email);
}

const INVALID_LINK = "This link is invalid or has expired. Ask for a new one.";

export async function resetPassword(token: string, password: string, ctx: RequestContext) {
  const used = await authRepository.useToken(hashToken(token), "password_reset", new Date());
  const user = used && (await userRepository.findByIdWithSecret(used.userId));
  if (!user || user.status !== "active") throw new BadRequestError(INVALID_LINK);
  await userRepository.update(user.id, {
    passwordHash: await hashPassword(password),
    failedLoginCount: 0,
    lockedUntil: null,
  });
  // A new password signs out every device
  await authRepository.deleteUserSessions(user.id);
  await auditService.record(actorOf(user, ctx), {
    action: "auth.password_reset",
    entityType: "user",
    entityId: user.id,
    summary: `${user.email} reset their password; all sessions ended`,
  });
  void authEmails.sendPasswordChanged(user.email, ctx.tenant.name, link(ctx, "/forgot-password"));
}

export async function acceptInvite(token: string, password: string, ctx: RequestContext) {
  const used = await authRepository.useToken(hashToken(token), "invite", new Date());
  const user = used && (await userRepository.findByIdWithSecret(used.userId));
  if (!user || user.status !== "invited") {
    throw new BadRequestError("This invite link is invalid or has expired. Ask your administrator for a new one.");
  }
  await userRepository.update(user.id, { passwordHash: await hashPassword(password), status: "active" });
  await auditService.record(actorOf(user, ctx), {
    action: "user.invite_accepted",
    entityType: "user",
    entityId: user.id,
    summary: `${user.email} accepted their invite`,
  });
}

// Account security page (signed in)

async function signedInUser(userId: number) {
  const user = await userRepository.findByIdWithSecret(userId);
  if (!user) throw new UnauthorizedError();
  return user;
}

export async function mfaStatus(userId: number) {
  const user = await signedInUser(userId);
  return {
    enabled: user.totpEnabled,
    required: await mfaRequired(user),
    recoveryCodesLeft: user.totpEnabled ? await authRepository.countUnusedRecoveryCodes(user.id) : 0,
  };
}

export async function startMfaSetup(userId: number, ctx: RequestContext) {
  const user = await signedInUser(userId);
  if (user.totpEnabled) throw new ConflictError("Two-factor sign-in is already set up.");
  const secret = newSecret();
  await userRepository.update(user.id, { totpSecret: encryptSecret(secret, ctx.tenant.id), mfaLastStep: null });
  return { secret, qr: await enrolmentQr(secret, user.email, ctx.tenant.name) };
}

// Checks a current code for a signed-in user (400, not 401: the session is fine)
async function requireCode(user: UserRow, code: string, ctx: RequestContext) {
  const secret = readSecret(user, ctx);
  const step = secret && acceptCode(user, secret, code);
  if (!step) throw new BadRequestError(INVALID_CODE);
  await userRepository.update(user.id, { mfaLastStep: step });
}

export async function enableMfa(userId: number, code: string, ctx: RequestContext) {
  const user = await signedInUser(userId);
  if (user.totpEnabled) throw new ConflictError("Two-factor sign-in is already set up.");
  if (!user.totpSecret) throw new BadRequestError("Start the setup first.");
  await requireCode(user, code, ctx);
  await userRepository.update(user.id, { totpEnabled: true });
  await auditService.record(actorOf(user, ctx), {
    action: "auth.2fa_enrolled",
    entityType: "user",
    entityId: user.id,
    summary: `${user.email} set up two-factor sign-in`,
  });
  return { recoveryCodes: await issueRecoveryCodes(user.id) };
}

export async function regenerateRecoveryCodes(userId: number, code: string, ctx: RequestContext) {
  const user = await signedInUser(userId);
  if (!user.totpEnabled) throw new BadRequestError("Set up two-factor sign-in first.");
  await requireCode(user, code, ctx);
  await auditService.record(actorOf(user, ctx), {
    action: "auth.recovery_codes_regenerated",
    entityType: "user",
    entityId: user.id,
    summary: `${user.email} made new recovery codes; the old ones no longer work`,
  });
  return { recoveryCodes: await issueRecoveryCodes(user.id) };
}

export async function disableMfa(userId: number, code: string, ctx: RequestContext) {
  const user = await signedInUser(userId);
  if (!user.totpEnabled) throw new BadRequestError("Two-factor sign-in isn't set up.");
  if (await mfaRequired(user)) {
    throw new ForbiddenError("Two-factor sign-in is required for your account.");
  }
  await requireCode(user, code, ctx);
  await userRepository.update(user.id, { totpSecret: null, totpEnabled: false, mfaLastStep: null });
  await authRepository.replaceRecoveryCodes(user.id, []);
  await auditService.record(actorOf(user, ctx), {
    action: "auth.2fa_disabled",
    entityType: "user",
    entityId: user.id,
    summary: `${user.email} turned off two-factor sign-in`,
  });
}
