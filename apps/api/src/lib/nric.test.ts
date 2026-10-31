import { describe, expect, it } from "vitest";
import { maskNric, nricInputSchema } from "./nric";

describe("NRIC/FIN input", () => {
  const ok = (v: string) => nricInputSchema.safeParse(v).success;

  it("accepts valid NRICs and FINs (checksum), normalising case and spaces", () => {
    for (const v of ["S1234567D", "t0123456g", " G1234567X ", "F1234567N", "M1234567K"]) {
      expect(ok(v), v).toBe(true);
    }
    expect(nricInputSchema.parse(" s1234567d ")).toBe("S1234567D");
  });

  it("rejects bad checksums and formats", () => {
    for (const v of ["S1234567A", "G1234567N", "A1234567D", "S123456D", "S12345678D"]) {
      expect(ok(v), v).toBe(false);
    }
  });

  it("accepts the masked value an edit form sends back, and blank as clear", () => {
    expect(ok("*****567D")).toBe(true);
    expect(nricInputSchema.parse("")).toBeNull();
    expect(maskNric("S1234567D")).toBe("*****567D");
  });
});
