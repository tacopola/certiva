import crypto from "node:crypto";
import { and, eq, isNotNull, like, not } from "drizzle-orm";
import type { Database } from "./client";
import { fieldCipher, nricContext, totpContext } from "./crypto";
import { employees, users } from "./schema";

// Data changes that need application keys, so they can't be plain SQL migrations.
// `pnpm db:migrate` runs them after the SQL migrations, as the owner (no RLS).
// Each is idempotent. They bring a pilot database (Phase D) up to the current
// encryption scheme, and fail loudly instead of guessing when a key is missing.

export interface DataStepKeys {
  PII_ENCRYPTION_KEY?: string;
  MFA_ENCRYPTION_KEY?: string;
  // The pilot app's JWT_SECRET: its TOTP secrets were encrypted with a key derived from it
  LEGACY_JWT_SECRET?: string;
}

function required(keys: DataStepKeys, name: keyof DataStepKeys, why: string): string {
  const value = keys[name];
  if (!value) throw new Error(`${name} must be set: ${why}`);
  return value;
}

// Plaintext NRIC/FIN (pilot column nric_fin) -> nric_fin_enc
async function encryptNric(db: Database, keys: DataStepKeys) {
  const rows = await db
    .select({ id: employees.id, tenantId: employees.tenantId, plain: employees.nricFinPlaintext })
    .from(employees)
    .where(isNotNull(employees.nricFinPlaintext));
  if (rows.length === 0) return 0;
  const pii = fieldCipher(required(keys, "PII_ENCRYPTION_KEY", `${rows.length} NRIC/FIN values are not encrypted yet`));
  for (const row of rows) {
    await db
      .update(employees)
      .set({ nricFinEnc: pii.encrypt(row.plain!, nricContext(row.tenantId)), nricFinPlaintext: null })
      .where(eq(employees.id, row.id));
  }
  return rows.length;
}

// The pilot's format: iv.tag.data (base64), AES-256-GCM, key = sha256(`${JWT_SECRET}:totp`)
function decryptLegacyTotp(stored: string, jwtSecret: string): string {
  const key = crypto.createHash("sha256").update(`${jwtSecret}:totp`).digest();
  const [iv, tag, data] = stored.split(".").map((part) => Buffer.from(part, "base64"));
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

// Pilot TOTP secrets -> MFA_ENCRYPTION_KEY
async function reencryptTotp(db: Database, keys: DataStepKeys) {
  const rows = await db
    .select({ id: users.id, tenantId: users.tenantId, secret: users.totpSecret })
    .from(users)
    .where(and(isNotNull(users.totpSecret), not(like(users.totpSecret, "v1:%"))));
  if (rows.length === 0) return 0;
  const why = `${rows.length} TOTP secrets use the pilot app's encryption`;
  const legacySecret = required(keys, "LEGACY_JWT_SECRET", why);
  const mfa = fieldCipher(required(keys, "MFA_ENCRYPTION_KEY", why));
  for (const row of rows) {
    const plain = decryptLegacyTotp(row.secret!, legacySecret);
    await db
      .update(users)
      .set({ totpSecret: mfa.encrypt(plain, totpContext(row.tenantId)) })
      .where(eq(users.id, row.id));
  }
  return rows.length;
}

export async function runDataSteps(db: Database, keys: DataStepKeys) {
  return db.transaction(async (tx) => {
    const t = tx as unknown as Database;
    return { nricEncrypted: await encryptNric(t, keys), totpReencrypted: await reencryptTotp(t, keys) };
  });
}

