import bcrypt from "bcryptjs";
import { ForbiddenError, UnauthorizedError } from "../../lib/errors";
import { STAFF_ROLES } from "../../lib/session";
import { decryptSecret, encryptSecret, enrolmentQr, newSecret, verifyCode } from "../../lib/totp";
import * as auditService from "../audit/audit.service";
import * as userRepository from "../users/user.repository";
import type { LoginInput, Portal } from "./auth.schema";

type UserRow = NonNullable<Awaited<ReturnType<typeof userRepository.findByEmailWithPassword>>>;

// Used when the email doesn't exist so the timing doesn't give it away
const DUMMY_HASH = bcrypt.hashSync("no-such-account-placeholder", 12);

// The 2FA secret, or null if it can't be decrypted
function readSecret(user: UserRow): string | null {
  if (!user.totpSecret) return null;
  try {
    return decryptSecret(user.totpSecret);
  } catch {
    return null;
  }
}

const UNREADABLE_2FA =
  "Your two-factor setup can no longer be read (the server's JWT_SECRET changed). Ask another IT account to reset your 2FA, or run: pnpm --filter @certiva/api reset-2fa -- <tenant> your-email";

// Step 1 for both logins: check the password, the account and the portal
export async function verifyPassword({ email, password }: LoginInput, portal: Portal, ip?: string) {
  const user = await userRepository.findByEmailWithPassword(email);
  // Same error for an unknown email and a wrong password
  const passwordOk = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !passwordOk) {
    await auditService.record(
      null,
      { action: "auth.login_failed", summary: `Failed ${portal} sign-in for ${email}` },
      email
    );
    throw new UnauthorizedError("Invalid email or password");
  }

  if (!user.active) {
    await auditService.record(actorOf(user, ip), {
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
  return user;
}

const actorOf = (user: UserRow, ip?: string) => ({
  id: user.id,
  email: user.email,
  role: user.role,
  ip,
});

// Last step: log the sign-in. The controller sets the cookie
export async function completeSignIn(user: UserRow, portal: Portal, ip?: string) {
  await userRepository.update(user.id, { lastLoginAt: new Date() });
  await auditService.record(actorOf(user, ip), {
    action: "auth.login",
    entityType: "user",
    entityId: user.id,
    summary: `${user.email} signed in to the ${portal === "it" ? "IT portal" : "app"}`,
  });
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

// IT step 2: set up 2FA if needed, otherwise ask for the code
export async function startTwoFactor(user: UserRow) {
  if (user.totpEnabled) {
    if (!readSecret(user)) throw new ForbiddenError(UNREADABLE_2FA);
    return { step: "verify" as const };
  }
  // Not set up yet: reuse the pending secret or make a new one
  let secret = readSecret(user);
  if (!secret) {
    secret = newSecret();
    await userRepository.update(user.id, { totpSecret: encryptSecret(secret) });
  }
  return { step: "setup" as const, secret, qr: await enrolmentQr(secret, user.email) };
}

export async function verifyTwoFactor(userId: number, code: string, ip?: string) {
  const user = await userRepository.findByIdWithSecret(userId);
  if (!user || !user.active || user.role !== "it" || !user.totpSecret) {
    throw new UnauthorizedError("Your sign-in expired. Enter your password again.");
  }
  const secret = readSecret(user);
  if (!secret) throw new ForbiddenError(UNREADABLE_2FA);
  if (!verifyCode(secret, code)) {
    await auditService.record(actorOf(user, ip), {
      action: "auth.2fa_failed",
      entityType: "user",
      entityId: user.id,
      summary: `Wrong 2FA code for ${user.email}`,
    });
    throw new UnauthorizedError("That code is not valid. Check your authenticator app.");
  }
  if (!user.totpEnabled) {
    await userRepository.update(user.id, { totpEnabled: true });
    await auditService.record(actorOf(user, ip), {
      action: "auth.2fa_enrolled",
      entityType: "user",
      entityId: user.id,
      summary: `${user.email} set up two-factor sign-in`,
    });
  }
  return completeSignIn(user, "it", ip);
}

// Look the user up fresh so name changes show right away
export async function getCurrentUser(id: number) {
  const user = await userRepository.findById(id);
  if (!user || !user.active) throw new UnauthorizedError();
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}
