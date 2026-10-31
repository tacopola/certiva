import crypto from "node:crypto";
import { Secret, TOTP } from "otpauth";
import QRCode from "qrcode";
import { env } from "../config/env";

// 2FA codes for the IT portal (Google Authenticator etc.)

const ISSUER = "OTCBC Tracker";

// Secrets are encrypted with a key from JWT_SECRET.
// If JWT_SECRET changes, IT has to set up 2FA again
const key = crypto.createHash("sha256").update(`${env.JWT_SECRET}:totp`).digest();

export function encryptSecret(base32: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(base32, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}

export function decryptSecret(stored: string): string {
  const [iv, tag, data] = stored.split(".").map((part) => Buffer.from(part, "base64"));
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

export function newSecret(): string {
  return new Secret({ size: 20 }).base32;
}

function totp(secretBase32: string, label = "") {
  return new TOTP({ issuer: ISSUER, label, secret: Secret.fromBase32(secretBase32) });
}

// Note: a code can be reused within its ~90s window
export function verifyCode(secretBase32: string, code: string): boolean {
  return totp(secretBase32).validate({ token: code, window: 1 }) !== null;
}

// QR code for the authenticator app
export function enrolmentQr(secretBase32: string, email: string): Promise<string> {
  return QRCode.toDataURL(totp(secretBase32, email).toString());
}
