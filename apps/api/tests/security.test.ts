// Phase 3 security controls: sessions, lockout, password reset, MFA, CSRF, NRIC.
// Runs in its own tenant so policy changes can't affect other test files.
import crypto from "node:crypto";
import { Secret, TOTP } from "otpauth";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { RoleKey } from "@certiva/shared";

const enabled = Boolean(process.env.TEST_DATABASE_URL);

describe.skipIf(!enabled)("security", async () => {
  const { createApp } = await import("../src/app");
  const { db, eq, inArray, pool, withTenant } = await import("@certiva/db");
  const schema = await import("@certiva/db/schema");
  const { ensureTenant, onTenant, hostOf } = await import("./helpers");
  const { lastEmailTo, outbox, tokenIn } = await import("./outbox");
  const userRepository = await import("../src/modules/users/user.repository");
  const { hashPassword } = await import("../src/lib/passwords");
  const bcrypt = (await import("bcryptjs")).default;

  const tenant = await ensureTenant("security-test", "Security Test");
  const app = onTenant(createApp(), tenant.subdomain);
  const as = <T>(fn: () => Promise<T>) => withTenant(tenant.id, fn);
  const tag = crypto.randomUUID().slice(0, 8);
  const password = "a-long-test-password";
  const userIds: number[] = [];
  const employeeIds: number[] = [];

  async function makeUser(name: string, role: RoleKey, passwordHash?: string) {
    const email = `${name}-${tag}@test.local`;
    const user = await as(async () =>
      userRepository.create({ name, email, role, passwordHash: passwordHash ?? (await hashPassword(password)) })
    );
    userIds.push(user.id);
    return { ...user, email };
  }

  const login = (email: string, pw = password, agent = request.agent(app)) =>
    agent.post("/api/auth/login").send({ email, password: pw });

  // A code for `steps` time steps from now (the server accepts ±1 step). Each user may
  // use a step once, so successive sign-ins use 0 then 1
  const code = (secret: string, steps = 0) =>
    new TOTP({ secret: Secret.fromBase32(secret) }).generate({ timestamp: Date.now() + steps * 30_000 });

  const it_ = await makeUser("it", "tenant_admin");
  let itAgent: ReturnType<typeof request.agent>;
  let itSecret: string;

  beforeAll(async () => {
    itAgent = request.agent(app);
    const step = await itAgent.post("/api/auth/login").send({ email: it_.email, password }).expect(200);
    itSecret = step.body.secret;
    await itAgent.post("/api/auth/mfa/verify").send({ code: code(itSecret) }).expect(200);
    await itAgent.patch("/api/settings").send({ mfaPolicy: "optional" }).expect(200);
  });

  afterAll(async () => {
    await as(async () => {
      if (employeeIds.length) await db.delete(schema.employees).where(inArray(schema.employees.id, employeeIds));
      await db.delete(schema.users).where(inArray(schema.users.id, userIds));
    });
    await pool.end();
  });

  describe("sessions", () => {
    it("live in an httpOnly, SameSite=Lax cookie, and signing out ends them on the server", async () => {
      const user = await makeUser("session", "user");
      const res = await login(user.email).expect(200);
      const setCookie = String(res.headers["set-cookie"]);
      expect(setCookie).toMatch(/HttpOnly/);
      expect(setCookie).toMatch(/SameSite=Lax/);
      const cookie = setCookie.split(";")[0];
      await request(app).get("/api/auth/me").set("Cookie", cookie).expect(200);
      await request(app).post("/api/auth/logout").set("Cookie", cookie).expect(204);
      // The same cookie, replayed after sign-out, is worthless
      await request(app).get("/api/auth/me").set("Cookie", cookie).expect(401);
    });

    it("expire after 12 idle hours and after 7 days regardless", async () => {
      const user = await makeUser("idle", "user");
      const agent = request.agent(app);
      await login(user.email, password, agent).expect(200);
      const age = (set: Partial<typeof schema.sessions.$inferInsert>) =>
        as(() => db.update(schema.sessions).set(set).where(eq(schema.sessions.userId, user.id)));

      await age({ lastSeenAt: new Date(Date.now() - 13 * 3600_000) });
      await agent.get("/api/auth/me").expect(401);

      await login(user.email, password, agent).expect(200);
      await age({ expiresAt: new Date(Date.now() - 1000) });
      await agent.get("/api/auth/me").expect(401);
    });
  });

  describe("lockout", () => {
    it("locks the account after 5 failures, answering like a wrong password", async () => {
      const user = await makeUser("lock", "user");
      for (let i = 0; i < 5; i++) await login(user.email, "wrong-password").expect(401);
      const locked = await login(user.email);
      expect(locked.status).toBe(401);
      expect(locked.body.error).toBe("Invalid email or password");
      expect(lastEmailTo(user.email)?.subject).toMatch(/locked for 15 minutes/);

      // When the lock ends, the right password works and the count starts over
      await as(() => db.update(schema.users).set({ lockedUntil: new Date(0) }).where(eq(schema.users.id, user.id)));
      await login(user.email).expect(200);
      const [row] = await as(() => db.select().from(schema.users).where(eq(schema.users.id, user.id)));
      expect(row.failedLoginCount).toBe(0);
    });
  });

  describe("passwords", () => {
    it("upgrades a pilot (bcrypt) hash to Argon2id at sign-in", async () => {
      const user = await makeUser("legacy", "user", await bcrypt.hash(password, 4));
      await login(user.email).expect(200);
      const [row] = await as(() => db.select().from(schema.users).where(eq(schema.users.id, user.id)));
      expect(row.passwordHash).toMatch(/^\$argon2id\$/);
      await login(user.email).expect(200);
    });

    it("forgot password: same answer for any email, one email a minute, links expire", async () => {
      const before = outbox.length;
      await request(app)
        .post("/api/auth/password/forgot")
        .send({ email: `nobody-${tag}@test.local` })
        .expect(204);
      const user = await makeUser("forgot", "user");
      await request(app).post("/api/auth/password/forgot").send({ email: user.email }).expect(204);
      await new Promise((r) => setTimeout(r, 50)); // the email isn't awaited
      expect(outbox.length).toBe(before + 1);
      await request(app).post("/api/auth/password/forgot").send({ email: user.email }).expect(204);
      await new Promise((r) => setTimeout(r, 50));
      expect(outbox.length).toBe(before + 1);

      const token = tokenIn(lastEmailTo(user.email));
      await as(() =>
        db.update(schema.authTokens).set({ expiresAt: new Date(0) }).where(eq(schema.authTokens.userId, user.id))
      );
      await request(app)
        .post("/api/auth/password/reset")
        .send({ token, password: "a-brand-new-password" })
        .expect(400);
    });
  });

  describe("MFA", () => {
    it("is required at sign-in when the tenant requires it, ending with recovery codes", async () => {
      const user = await makeUser("required", "user");
      await itAgent.patch("/api/settings").send({ mfaPolicy: "required" }).expect(200);
      try {
        const agent = request.agent(app);
        const step = await login(user.email, password, agent).expect(200);
        expect(step.body).toMatchObject({ step: "setup" });
        expect(step.body.qr).toMatch(/^data:image\/png;base64,/);
        // Half-way through, the session reaches nothing else
        await agent.get("/api/auth/me").expect(401);
        const done = await agent
          .post("/api/auth/mfa/verify")
          .send({ code: code(step.body.secret) })
          .expect(200);
        expect(done.body.recoveryCodes).toHaveLength(10);
        await agent.get("/api/auth/me").expect(200);

        // Required: can't be turned off
        await agent
          .post("/api/auth/mfa/disable")
          .send({ code: code(step.body.secret, 1) })
          .expect(403);
      } finally {
        await itAgent.patch("/api/settings").send({ mfaPolicy: "optional" }).expect(200);
      }
    });

    it("accepts each code once, and recovery codes once each", async () => {
      const user = await makeUser("replay", "tenant_admin");
      const first = request.agent(app);
      const step = await first.post("/api/auth/login").send({ email: user.email, password }).expect(200);
      const used = code(step.body.secret);
      const done = await first.post("/api/auth/mfa/verify").send({ code: used }).expect(200);
      const [recovery] = done.body.recoveryCodes as string[];

      // The same code again, on a new sign-in: rejected
      const second = request.agent(app);
      await second.post("/api/auth/login").send({ email: user.email, password }).expect(200);
      await second.post("/api/auth/mfa/verify").send({ code: used }).expect(401);

      // Lost phone: a recovery code works once
      const r1 = await second.post("/api/auth/mfa/recover").send({ code: recovery.toUpperCase() }).expect(200);
      expect(r1.body.recoveryCodesLeft).toBe(9);
      const third = request.agent(app);
      await third.post("/api/auth/login").send({ email: user.email, password }).expect(200);
      await third.post("/api/auth/mfa/recover").send({ code: recovery }).expect(401);
    });

    it("ends a half-finished sign-in after 5 wrong codes", async () => {
      const user = await makeUser("guess", "tenant_admin");
      const agent = request.agent(app);
      const step = await agent.post("/api/auth/login").send({ email: user.email, password }).expect(200);
      for (let i = 0; i < 5; i++) {
        await agent.post("/api/auth/mfa/verify").send({ code: "000000" }).expect(401);
      }
      const res = await agent.post("/api/auth/mfa/verify").send({ code: code(step.body.secret) });
      expect(res.status).toBe(401);
    });

    it("can be turned on and off by users when the tenant leaves it optional", async () => {
      const user = await makeUser("optional", "user");
      const agent = request.agent(app);
      await login(user.email, password, agent).expect(200);
      expect((await agent.get("/api/auth/mfa").expect(200)).body).toEqual({
        enabled: false,
        required: false,
        recoveryCodesLeft: 0,
      });
      const { secret } = (await agent.post("/api/auth/mfa/setup").expect(200)).body;
      await agent.post("/api/auth/mfa/enable").send({ code: "000000" }).expect(400);
      const enabled = await agent.post("/api/auth/mfa/enable").send({ code: code(secret) }).expect(200);
      expect(enabled.body.recoveryCodes).toHaveLength(10);
      // Now sign-in asks for a code
      expect((await login(user.email).expect(200)).body).toEqual({ step: "verify" });
      await agent.post("/api/auth/mfa/disable").send({ code: code(secret, 1) }).expect(204);
      expect((await login(user.email).expect(200)).body.email).toBe(user.email);
    });

    it("a tenant admin reset of someone's MFA signs them out", async () => {
      const user = await makeUser("reset2fa", "user");
      const agent = request.agent(app);
      await login(user.email, password, agent).expect(200);
      await itAgent.post(`/api/users/${user.id}/reset-2fa`).expect(204);
      await agent.get("/api/auth/me").expect(401);
    });
  });

  describe("CSRF", () => {
    it("rejects state-changing requests from another origin, even a sibling subdomain", async () => {
      const user = await makeUser("csrf", "user");
      const agent = request.agent(app);
      await login(user.email, password, agent).expect(200);
      await agent
        .post("/api/employees")
        .set("Origin", "http://evil.certiva.localhost:5173")
        .send({ name: `CSRF ${tag}`, employeeType: "worker" })
        .expect(403);
      const ok = await agent
        .post("/api/employees")
        .set("Origin", `http://${hostOf(tenant.subdomain)}`)
        .send({ name: `CSRF ${tag}`, employeeType: "worker" })
        .expect(201);
      employeeIds.push(ok.body.id);
    });
  });

  describe("NRIC/FIN", () => {
    it("is stored encrypted, shown masked, and revealed only through an audited endpoint", async () => {
      const user = await makeUser("nric", "user");
      const agent = request.agent(app);
      await login(user.email, password, agent).expect(200);
      const created = await agent
        .post("/api/employees")
        .send({ name: `NRIC ${tag}`, employeeType: "worker", nricFin: "s1234567d" })
        .expect(201);
      employeeIds.push(created.body.id);
      expect(created.body.nricFin).toBe("*****567D");
      expect(JSON.stringify(created.body)).not.toContain("S1234567D");
      expect(JSON.stringify((await agent.get("/api/employees").expect(200)).body)).not.toContain("S1234567D");

      const [row] = await as(() =>
        db.select().from(schema.employees).where(eq(schema.employees.id, created.body.id))
      );
      expect(row.nricFinEnc).toMatch(/^v1:/);
      expect(row.nricFinPlaintext).toBeNull();

      // An edit form sends the masked value back: unchanged
      await agent
        .patch(`/api/employees/${created.body.id}`)
        .send({ nricFin: "*****567D", department: "Ops" })
        .expect(200);
      await agent.patch(`/api/employees/${created.body.id}`).send({ nricFin: "*****999Z" }).expect(400);
      await agent.patch(`/api/employees/${created.body.id}`).send({ nricFin: "S1234567A" }).expect(400);

      const revealed = await agent.get(`/api/employees/${created.body.id}/nric`).expect(200);
      expect(revealed.body).toEqual({ nricFin: "S1234567D" });
      const audit = await itAgent.get("/api/audit-logs").query({ action: "employee.nric_revealed" }).expect(200);
      expect(audit.body.entries.some((e: { entityId: number }) => e.entityId === created.body.id)).toBe(true);
    });
  });
});
