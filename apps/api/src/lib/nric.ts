import { fieldCipher, nricContext } from "@certiva/db/crypto";
import { z } from "zod";
import { env } from "../config/env";

// NRIC/FIN: encrypted at rest, masked in every response and export.
// The full value is only returned by the audited reveal endpoint
const cipher = fieldCipher(env.PII_ENCRYPTION_KEY, "PII_ENCRYPTION_KEY");

const FORMAT = /^[STFGM]\d{7}[A-Z]$/;
// What the API returns: last 3 digits and the checksum letter (PDPC guidance)
const MASKED = /^\*{5}\d{3}[A-Z]$/;

// Checksum for S/T (citizens, PRs) and F/G (FIN). M-series FINs (2022+) are format-checked only
function checksumOk(id: string): boolean {
  const prefix = id[0];
  if (prefix === "M") return true;
  const weights = [2, 7, 6, 5, 4, 3, 2];
  let sum = [...id.slice(1, 8)].reduce((n, d, i) => n + Number(d) * weights[i], 0);
  if (prefix === "T" || prefix === "G") sum += 4;
  const letters = prefix === "S" || prefix === "T" ? "JZIHGFEDCBA" : "XWUTRQPNMLK";
  return letters[sum % 11] === id[8];
}

export function maskNric(id: string): string {
  return `*****${id.slice(-4)}`;
}

// Form input: a real NRIC/FIN, or the masked value sent back unchanged (an edit
// form round-trips what the API showed it). Blank clears it
export const nricInputSchema = z
  .string()
  .trim()
  .toUpperCase()
  .nullish()
  .transform((v) => v || null)
  .refine(
    (v) => v === null || MASKED.test(v) || (FORMAT.test(v) && checksumOk(v)),
    "Enter a valid NRIC/FIN, e.g. S1234567D"
  );

export const isMaskedNric = (v: string) => MASKED.test(v);

export function encryptNric(id: string, tenantId: number): string {
  return cipher.encrypt(id, nricContext(tenantId));
}

export function decryptNric(stored: string, tenantId: number): string {
  return cipher.decrypt(stored, nricContext(tenantId));
}
