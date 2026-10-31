import { describe, expect, it } from "vitest";
import { subdomainOf } from "./tenant-host";

describe("subdomainOf", () => {
  const base = "certiva.localhost";

  it("reads the tenant label, ignoring case and port", () => {
    expect(subdomainOf("pilot.certiva.localhost", base)).toBe("pilot");
    expect(subdomainOf("Acme-2.Certiva.Localhost:5173", base)).toBe("acme-2");
  });

  it("rejects hosts that aren't exactly one label under the base domain", () => {
    for (const host of [
      undefined,
      "",
      "certiva.localhost",
      "localhost:5173",
      "a.b.certiva.localhost",
      "evilcertiva.localhost",
      "pilot.certiva.localhost.evil.com",
      "-pilot.certiva.localhost",
      "pi_lot.certiva.localhost",
    ]) {
      expect(subdomainOf(host, base)).toBeNull();
    }
  });
});
