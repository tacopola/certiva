import { fieldCipher, totpContext } from "@certiva/db/crypto";
import { Secret, TOTP } from "otpauth";
import QRCode from "qrcode";
import { env } from "../config/env";

// TOTP (RFC 6238: SHA-1, 6 digits, 30 s): Google / Microsoft Authenticator etc.
const cipher = fieldCipher(env.MFA_ENCRYPTION_KEY, "MFA_ENCRYPTION_KEY");

// owner: the tenant's id, or "platform" for service admins
export function encryptSecret(base32: string, owner: number | "platform"): string {
  return cipher.encrypt(base32, totpContext(owner));
}

// null if it can't be read (another key, or tampered)
export function decryptSecret(stored: string, owner: number | "platform"): string | null {
  try {
    return cipher.decrypt(stored, totpContext(owner));
  } catch {
    return null;
  }
}

export function newSecret(): string {
  return new Secret({ size: 20 }).base32;
}

function totp(secretBase32: string, label = "", issuer = "Certiva") {
  return new TOTP({ issuer, label, secret: Secret.fromBase32(secretBase32) });
}

// The code's time step if it's valid (window ±1 step), else null.
// Callers reject a step at or before the last one used, so a code works once
export function verifyCode(secretBase32: string, code: string, now = Date.now()): number | null {
  const t = totp(secretBase32);
  const delta = t.validate({ token: code, window: 1, timestamp: now });
  return delta === null ? null : t.counter({ timestamp: now }) + delta;
}

// QR code for the authenticator app
export function enrolmentQr(secretBase32: string, email: string, tenantName: string): Promise<string> {
  return QRCode.toDataURL(totp(secretBase32, email, `Certiva – ${tenantName}`).toString());
}
