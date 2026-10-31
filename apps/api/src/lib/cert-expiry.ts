// Expiry helpers. Dates are "YYYY-MM-DD" and the math is done in UTC

export type CertStatus = "valid" | "expiring_soon" | "expired";

// "Expiring soon" means within this many days
const EXPIRING_SOON_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

// Days from today to the date (negative if it's past)
export function daysUntil(dateStr: string, now = new Date()): number {
  const target = new Date(dateStr + "T00:00:00Z").getTime();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((target - today) / DAY_MS);
}

export function computeStatus(expiryDateStr: string, now = new Date()): CertStatus {
  const days = daysUntil(expiryDateStr, now);
  if (days < 0) return "expired";
  if (days <= EXPIRING_SOON_DAYS) return "expiring_soon";
  return "valid";
}

// Expiry date from the issue date and validity in months
export function computeExpiryDate(issueDateStr: string, validityMonths: number): string {
  const d = new Date(issueDateStr + "T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + validityMonths);
  return d.toISOString().slice(0, 10);
}
