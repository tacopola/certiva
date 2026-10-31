import { and, count, db, desc, eq, gt, isNull, lt, sql } from "@certiva/db";
import { authTokens, mfaRecoveryCodes, sessions } from "@certiva/db/schema";

// Sessions, single-use tokens and recovery codes. RLS keeps all of them to the
// request's tenant, so a session or link from another tenant is simply not found

type NewSession = typeof sessions.$inferInsert;

export async function createSession(values: NewSession) {
  await db.insert(sessions).values(values);
}

export async function findSession(idHash: string) {
  const [row] = await db.select().from(sessions).where(eq(sessions.idHash, idHash));
  return row;
}

export async function touchSession(idHash: string, now: Date) {
  await db.update(sessions).set({ lastSeenAt: now }).where(eq(sessions.idHash, idHash));
}

export async function addMfaAttempt(idHash: string): Promise<number> {
  const [row] = await db
    .update(sessions)
    .set({ mfaAttempts: sql`${sessions.mfaAttempts} + 1` })
    .where(eq(sessions.idHash, idHash))
    .returning({ attempts: sessions.mfaAttempts });
  return row?.attempts ?? 0;
}

export async function deleteSession(idHash: string) {
  await db.delete(sessions).where(eq(sessions.idHash, idHash));
}

// Signs the user out everywhere
export async function deleteUserSessions(userId: number) {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

// Housekeeping: expired sessions of this user (called at sign-in)
export async function deleteExpiredSessions(userId: number, now: Date) {
  await db
    .delete(sessions)
    .where(and(eq(sessions.userId, userId), lt(sessions.expiresAt, now)));
}

type Purpose = (typeof authTokens.$inferSelect)["purpose"];

// A new link replaces any unused one of the same kind
export async function replaceToken(
  userId: number,
  purpose: Purpose,
  tokenHash: string,
  expiresAt: Date
) {
  await db
    .delete(authTokens)
    .where(
      and(eq(authTokens.userId, userId), eq(authTokens.purpose, purpose), isNull(authTokens.usedAt))
    );
  await db.insert(authTokens).values({ userId, purpose, tokenHash, expiresAt });
}

export async function latestTokenCreatedAt(userId: number, purpose: Purpose) {
  const [row] = await db
    .select({ createdAt: authTokens.createdAt })
    .from(authTokens)
    .where(and(eq(authTokens.userId, userId), eq(authTokens.purpose, purpose)))
    .orderBy(desc(authTokens.createdAt))
    .limit(1);
  return row?.createdAt;
}

// Marks the token used and returns its user, or undefined if it's unknown, used or expired.
// One UPDATE, so two requests can't both use it
export async function useToken(tokenHash: string, purpose: Purpose, now: Date) {
  const [row] = await db
    .update(authTokens)
    .set({ usedAt: now })
    .where(
      and(
        eq(authTokens.tokenHash, tokenHash),
        eq(authTokens.purpose, purpose),
        isNull(authTokens.usedAt),
        gt(authTokens.expiresAt, now)
      )
    )
    .returning({ userId: authTokens.userId });
  return row;
}

export async function replaceRecoveryCodes(userId: number, codeHashes: string[]) {
  await db.delete(mfaRecoveryCodes).where(eq(mfaRecoveryCodes.userId, userId));
  if (codeHashes.length) {
    await db.insert(mfaRecoveryCodes).values(codeHashes.map((codeHash) => ({ userId, codeHash })));
  }
}

// Single use: true if an unused code matched (and is now used)
export async function useRecoveryCode(userId: number, codeHash: string, now: Date) {
  const rows = await db
    .update(mfaRecoveryCodes)
    .set({ usedAt: now })
    .where(
      and(
        eq(mfaRecoveryCodes.userId, userId),
        eq(mfaRecoveryCodes.codeHash, codeHash),
        isNull(mfaRecoveryCodes.usedAt)
      )
    )
    .returning({ id: mfaRecoveryCodes.id });
  return rows.length > 0;
}

export async function countUnusedRecoveryCodes(userId: number) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(mfaRecoveryCodes)
    .where(and(eq(mfaRecoveryCodes.userId, userId), isNull(mfaRecoveryCodes.usedAt)));
  return n;
}

