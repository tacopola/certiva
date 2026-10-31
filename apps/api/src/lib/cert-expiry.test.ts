import { describe, expect, it } from "vitest";
import { computeExpiryDate, computeStatus, daysUntil } from "./cert-expiry";

const now = new Date("2026-10-03T15:00:00Z");

describe("cert-expiry", () => {
  it("counts whole days in UTC", () => {
    expect(daysUntil("2026-10-03", now)).toBe(0);
    expect(daysUntil("2026-10-04", now)).toBe(1);
    expect(daysUntil("2026-10-01", now)).toBe(-2);
  });

  it("classifies status at the 30-day and expiry boundaries", () => {
    expect(computeStatus("2026-10-02", now)).toBe("expired");
    expect(computeStatus("2026-10-03", now)).toBe("expiring_soon");
    expect(computeStatus("2026-11-02", now)).toBe("expiring_soon");
    expect(computeStatus("2026-11-03", now)).toBe("valid");
  });

  it("adds validity months to the issue date", () => {
    expect(computeExpiryDate("2024-01-15", 36)).toBe("2027-01-15");
    expect(computeExpiryDate("2024-02-29", 12)).toBe("2025-03-01");
  });
});
