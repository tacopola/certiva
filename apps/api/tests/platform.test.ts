// The admin host and tenant lifecycle (Phase 5). Needs TEST_DATABASE_URL,
// TEST_PLATFORM_DATABASE_URL (certiva_platform) and TEST_OWNER_DATABASE_URL
import crypto from "node:crypto";
import { Secret, TOTP } from "otpauth";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const enabled = Boolean(process.env.TEST_DATABASE_URL && process.env.TEST_PLATFORM_DATABASE_URL);

describe.skipIf(!enabled)("admin host", async () => {
  const { createApp } = await import("../src/app");
  const { closePools, withPlatform } = await import("@certiva/db");
  const { onTenant, purgeTenant, tenantBySubdomain } = await import("./helpers");
  const { lastEmailTo, tokenIn } = await import("./outbox");
  const { hashPassword } = await import("../src/lib/passwords");
  const platformRepository = await import("../src/modules/platform/platform.repository");
  const tenantsService = await import("../src/modules/platform/platform-tenants.service");
  const tenantRepository = await import("../src/modules/tenants/tenant.repository");

  const base = createApp();
  const adminHost = onTenant(base, "admin");
  const tag = crypto.randomUUID().slice(0, 8);
  const password = "a-long-admin-password";
  const subdomain = `t-${tag}`;
  const tenantAdminEmail = `owner-${tag}@test.local`;
  const createdTenants: number[] = [];
  let adminId: number;
  const adminEmail = `ops-${tag}@certiva.test`;
  let admin: ReturnType<typeof request.agent>;
  let adminCookie: string;

  // A code for `steps` time steps from now; each account uses a step once
  const code = (secret: string, steps = 0) =>
    new TOTP({ secret: Secret.fromBase32(secret) }).generate({ timestamp: Date.now() + steps * 30_000 });

  beforeAll(async () => {
    const passwordHash = await hashPassword(password);
    adminId = (await withPlatform(() => platformRepository.createAdmin({ email: adminEmail, name: "Ops", passwordHash }))).id;
  });

  afterAll(async () => {
    for (const id of createdTenants) await purgeTenant(id);
    await withPlatform(() => platformRepository.deleteAdminSessions(adminId));
    await closePools();
  });

  describe("service admin sign-in", () => {
    it("always needs two-factor, set up on the first sign-in", async () => {
      admin = request.agent(adminHost);
      await request(adminHost).post("/api/auth/login").send({ email: adminEmail, password: "wrong-password" }).expect(401);
      const step = await admin.post("/api/auth/login").send({ email: adminEmail, password }).expect(200);
      expect(step.body.step).toBe("setup");
      // Half-way: nothing else is reachable
      await admin.get("/api/auth/me").expect(401);
      await admin.get("/api/tenants").expect(401);
      await admin.post("/api/auth/mfa/verify").send({ code: "000000" }).expect(401);
      const done = await admin.post("/api/auth/mfa/verify").send({ code: code(step.body.secret) }).expect(200);
      adminCookie = String(done.headers["set-cookie"]).split(";")[0];
      expect((await admin.get("/api/auth/me").expect(200)).body.email).toBe(adminEmail);

      // Next time: the code only
      const again = await request(adminHost).post("/api/auth/login").send({ email: adminEmail, password }).expect(200);
      expect(again.body).toEqual({ step: "verify" });
    });
  });

  describe("tenant lifecycle", () => {
    let tenantId: number;
        const tenantHost = () => onTenant(base, subdomain);

    it("rejects reserved, invalid and taken subdomains", async () => {
      const body = { name: "X", adminName: "Owner", adminEmail: `x-${tag}@test.local` };
      for (const bad of ["admin", "www", "Bad_Name", "-x", "a"]) {
        expect((await admin.post("/api/tenants").send({ ...body, subdomain: bad })).status, bad).toBe(400);
      }
      await admin.post("/api/tenants").send({ ...body, subdomain: "pilot" }).expect(409);
    });

    it("creates a tenant in one transaction: nothing is left if any step fails", async () => {
      const input = {
        name: "Rollback",
        subdomain: `rb-${tag}`,
        mfaPolicy: "optional" as const,
        adminName: "Owner",
        adminEmail: `rb-${tag}@test.local`,
      };
      await expect(
        withPlatform(async () => {
          await tenantsService.createTenant({ id: adminId, email: adminEmail }, input, {});
          throw new Error("a later step failed");
        })
      ).rejects.toThrow("a later step failed");
      expect(await tenantRepository.findBySubdomain(input.subdomain)).toBeUndefined();
    });

    it("creates a tenant whose invited admin signs in with two-factor", async () => {
      const res = await admin
        .post("/api/tenants")
        .send({ name: `Acme ${tag}`, subdomain, adminName: "Owner", adminEmail: tenantAdminEmail })
        .expect(201);
      expect(res.body).toMatchObject({ tenant: { subdomain, status: "active" }, inviteSent: true });
      tenantId = res.body.tenant.id;
      createdTenants.push(tenantId);

      // The invite links to the new tenant's host
      const invite = lastEmailTo(tenantAdminEmail)!;
      expect(invite.text).toContain(`${subdomain}.certiva.localhost`);
      await request(tenantHost())
        .post("/api/auth/invite/accept")
        .send({ token: tokenIn(invite), password: "owner-password-123" })
        .expect(204);
      const owner = request.agent(tenantHost());
      const step = await owner.post("/api/auth/login").send({ email: tenantAdminEmail, password: "owner-password-123" }).expect(200);
      expect(step.body.step).toBe("setup");
      await owner.post("/api/auth/mfa/verify").send({ code: code(step.body.secret) }).expect(200);
      const me = (await owner.get("/api/auth/me").expect(200)).body;
      expect(me.role).toBe("tenant_admin");
      // Seeded system roles: the owner can invite a viewer
      await owner.post("/api/users").send({ name: "V", email: `v-${tag}@test.local`, role: "viewer" }).expect(201);
    });

    it("manages the users of any tenant, recorded in that tenant's audit log too", async () => {
      const invited = await admin
        .post(`/api/tenants/${tenantId}/users`)
        .send({ name: "Second", email: `second-${tag}@test.local`, role: "user" })
        .expect(201);
      const users = (await admin.get(`/api/tenants/${tenantId}/users`).expect(200)).body as { id: number; email: string }[];
      expect(users.map((u) => u.email)).toEqual(expect.arrayContaining([tenantAdminEmail, `second-${tag}@test.local`]));
      const owner = users.find((u) => u.email === tenantAdminEmail)!;
      // A service admin's id never counts as the user's own (no "can't change your own role")
      await admin.patch(`/api/tenants/${tenantId}/users/${invited.body.id}`).send({ role: "viewer" }).expect(200);
      await admin.post(`/api/tenants/${tenantId}/users/${invited.body.id}/deactivate`).expect(200);
      await admin.post(`/api/tenants/${tenantId}/users/${owner.id}/reset-2fa`).expect(200);
      // The only tenant admin can't be demoted or suspended, by anyone
      await admin.patch(`/api/tenants/${tenantId}/users/${owner.id}`).send({ role: "user" }).expect(409);
      await admin.post(`/api/tenants/${tenantId}/users/${owner.id}/deactivate`).expect(409);
      await admin.get(`/api/tenants/999999/users`).expect(404);

      // Owner signs in again after the 2FA reset and sees who did it
      const ownerAgent = request.agent(tenantHost());
      const step = await ownerAgent.post("/api/auth/login").send({ email: tenantAdminEmail, password: "owner-password-123" }).expect(200);
      expect(step.body.step).toBe("setup");
      await ownerAgent.post("/api/auth/mfa/verify").send({ code: code(step.body.secret) }).expect(200);
      const log = (await ownerAgent.get("/api/audit-logs").query({ action: "user.", limit: 50 }).expect(200)).body.entries as {
        action: string;
        actorEmail: string;
        actorId: number | null;
        actorType: string;
      }[];
      const byAdmin = log.filter((e) => e.actorEmail === adminEmail);
      expect(byAdmin.map((e) => e.action)).toEqual(expect.arrayContaining(["user.create", "user.update", "user.deactivate", "user.reset_2fa"]));
      expect(byAdmin.every((e) => e.actorType === "platform_admin" && e.actorId === null)).toBe(true);
    });

    it("suspension blocks sign-in, ends sessions and stops reminders; reactivation restores access", async () => {
      const tenant = await tenantBySubdomain(subdomain);
      expect((await tenantRepository.listActive()).some((t) => t.id === tenant.id)).toBe(true);

      const signedIn = request.agent(tenantHost());
      const viewerEmail = `v-${tag}@test.local`;
      // A user with a password and no MFA, to hold a full session
      await admin.post(`/api/tenants/${tenantId}/users/${(await userIdOf(viewerEmail))}/resend-invite`).expect(200);
      await request(tenantHost())
        .post("/api/auth/invite/accept")
        .send({ token: tokenIn(lastEmailTo(viewerEmail)), password: "viewer-password-123" })
        .expect(204);
      await signedIn.post("/api/auth/login").send({ email: viewerEmail, password: "viewer-password-123" }).expect(200);
      await signedIn.get("/api/auth/me").expect(200);

      await admin.post(`/api/tenants/${tenantId}/suspend`).expect(200);
      expect((await signedIn.get("/api/auth/me")).status).toBe(403);
      expect((await request(tenantHost()).post("/api/auth/login").send({ email: viewerEmail, password: "viewer-password-123" })).status).toBe(403);
      // The expiry job only runs active tenants
      expect((await tenantRepository.listActive()).some((t) => t.id === tenant.id)).toBe(false);

      await admin.post(`/api/tenants/${tenantId}/reactivate`).expect(200);
      // The old session was revoked, not just paused
      await signedIn.get("/api/auth/me").expect(401);
      await request(tenantHost()).post("/api/auth/login").send({ email: viewerEmail, password: "viewer-password-123" }).expect(200);
    });

    async function userIdOf(email: string) {
      const users = (await admin.get(`/api/tenants/${tenantId}/users`).expect(200)).body as { id: number; email: string }[];
      return users.find((u) => u.email === email)!.id;
    }

    it("audits every admin action", async () => {
      const { entries } = (await admin.get("/api/audit-logs").query({ limit: 200 }).expect(200)).body as {
        entries: { action: string; actorEmail: string }[];
      };
      const mine = entries.filter((e) => e.actorEmail === adminEmail).map((e) => e.action);
      for (const action of [
        "auth.2fa_enrolled",
        "auth.login_failed",
        "tenant.create",
        "tenant_user.create",
        "tenant_user.update",
        "tenant_user.deactivate",
        "tenant_user.reset_2fa",
        "tenant_user.resend_invite",
        "tenant.suspend",
        "tenant.reactivate",
      ]) {
        expect(mine, action).toContain(action);
      }
    });
  });

  describe("host separation", () => {
    it("admin routes don't exist on tenant hosts, and tenant routes don't exist on the admin host", async () => {
      const pilot = onTenant(base, "pilot");
      // An admin session cookie means nothing on a tenant host
      await request(adminHost).get("/api/auth/me").set("Cookie", adminCookie).expect(200);
      await request(pilot).get("/api/auth/me").set("Cookie", adminCookie).expect(401);
      await request(pilot).get("/api/tenants").set("Cookie", adminCookie).expect(401);
      // Tenant modules: unknown on the admin host, even when signed in
      for (const path of ["/api/employees", "/api/users", "/api/compliance/summary"]) {
        expect((await admin.get(path)).status, path).toBe(404);
      }
      // A tenant can't be named "admin", so no tenant host is the admin host
      await admin.post("/api/tenants").send({ name: "X", subdomain: "admin", adminName: "A", adminEmail: "a@test.local" }).expect(400);
    });

    it("certiva_app (tenant hosts) can't read platform tables", async () => {
      const { platformDb, sql } = await import("@certiva/db");
      await expect(platformDb.execute(sql`select count(*) from platform_admins`)).rejects.toMatchObject({
        cause: { code: "42501" }, // insufficient_privilege
      });
    });
  });
});
