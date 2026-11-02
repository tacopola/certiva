// Route lint: every signed-in route declares a permission (target-architecture §6.2).
// Auth routes (/api/auth/*) and /api/health are the public ones, mounted before
// authenticate in app.ts
import { describe, expect, it } from "vitest";
import { PERMISSIONS } from "@certiva/shared";
import { MODULES } from "../src/app";
import { routeTable } from "./helpers";

describe("routes", () => {
  const routes = routeTable(MODULES);

  it("finds the routes", () => {
    expect(routes.length).toBeGreaterThan(50);
  });

  it("every route declares a known permission", () => {
    const missing = routes.filter((r) => !r.permission).map((r) => `${r.method} ${r.path}`);
    expect(missing).toEqual([]);
    for (const r of routes) expect(PERMISSIONS).toContain(r.permission);
  });
});
