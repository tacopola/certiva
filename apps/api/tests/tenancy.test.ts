// Tenant isolation: two tenants with mirror-image data; neither may see,
// change or reference the other's. Needs TEST_DATABASE_URL (certiva_app) and
// TEST_OWNER_DATABASE_URL (migration role, to create the second tenant).
import crypto from "node:crypto";
import { Secret, TOTP } from "otpauth";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const enabled = Boolean(process.env.TEST_DATABASE_URL);

describe.skipIf(!enabled)("tenant isolation", async () => {
  const { createApp } = await import("../src/app");
  const { db, pool, inArray, withTenant } = await import("@certiva/db");
  const schema = await import("@certiva/db/schema");
  const { ensureTenant, onTenant, tenantBySubdomain } = await import("./helpers");
  const userRepository = await import("../src/modules/users/user.repository");
  const { hashPassword } = await import("../src/lib/passwords");
  const { runExpiryNotificationScan } =
    await import("../src/modules/notifications/notification.service");
  const { tenantUrl } = await import("../src/lib/tenant-host");

  const base = createApp();
  const tag = crypto.randomUUID().slice(0, 8);
  const password = "password123";
  // The same email exists in both tenants: accounts are per tenant
  const sharedEmail = `shared-${tag}@test.local`;

  type Agent = ReturnType<typeof request.agent>;
  type Tenant = Awaited<ReturnType<typeof tenantBySubdomain>>;
  interface Side {
    tenant: Tenant;
    app: ReturnType<typeof onTenant>;
    marker: string;
    admin: Agent;
    adminCookie: string;
    it: Agent;
    userIds: number[];
    itEmail: string;
    hrEmail: string;
    employeeId: number;
    projectId: number;
    certTypeId: number;
    certId: number;
    equipmentId: number;
    procurementId: number;
    teamId: number;
  }

  const as = <T>(side: { tenant: Tenant }, fn: () => Promise<T>) => withTenant(side.tenant.id, fn);

  async function setUp(tenant: Tenant): Promise<Side> {
    const app = onTenant(base, tenant.subdomain);
    // Unique per tenant and run, so leaks are easy to spot in any response
    const marker = `${tenant.subdomain}-${tag}`;
    const itEmail = `it-${marker}@test.local`;
    const hrEmail = `hr-${marker}@test.local`;
    const passwordHash = await hashPassword(password);
    const userIds = await withTenant(tenant.id, async () => {
      // HR gets the employee reminders where the tenant has that team
      const hrTeam = (await db.select().from(schema.teams)).filter((t) => t.name === "HR").map((t) => t.id);
      const ids: number[] = [];
      for (const [email, role, teamIds] of [
        [sharedEmail, "user", []],
        [hrEmail, "user", hrTeam],
        [itEmail, "tenant_admin", []],
      ] as const) {
        const u = await userRepository.create({
          name: `User ${marker}`,
          email,
          role,
          teamIds: [...teamIds],
          passwordHash,
        });
        ids.push(u.id);
      }
      return ids;
    });

    const admin = request.agent(app);
    const login = await admin.post("/api/auth/login").send({ email: sharedEmail, password }).expect(200);
    const adminCookie = String(login.headers["set-cookie"]).split(";")[0];

    const it = request.agent(app);
    const step = await it.post("/api/auth/login").send({ email: itEmail, password }).expect(200);
    const code = new TOTP({ secret: Secret.fromBase32(step.body.secret) }).generate();
    await it.post("/api/auth/mfa/verify").send({ code }).expect(200);

    const certTypeId = (
      await it
        .post("/api/certification-types")
        .send({ name: `Type ${marker}`, validityMonths: 1 })
        .expect(201)
    ).body.id;
    const employeeId = (
      await admin
        .post("/api/employees")
        .send({ name: `Worker ${marker}`, employeeType: "worker" })
        .expect(201)
    ).body.id;
    // Same project code in both tenants: codes are unique per tenant only
    const projectId = (
      await admin.post("/api/projects").send({ code: `P-${tag}`, name: `Site ${marker}` }).expect(201)
    ).body.id;
    // Issued long ago with 1-month validity: expired, so the reminder scan picks it up
    const certId = (
      await admin
        .post("/api/employee-certificates")
        .field("employeeId", employeeId)
        .field("certificationId", certTypeId)
        .field("issueDate", "2020-01-01")
        .attach("file", Buffer.from("%PDF-1.4 test"), "cert.pdf")
        .expect(201)
    ).body.id;
    const equipmentId = (
      await admin
        .post("/api/equipment")
        .field("name", `Crane ${marker}`)
        .field("category", "lifting")
        .field("projectId", projectId)
        .field("nextInspectionDate", "2030-01-01")
        .expect(201)
    ).body.id;
    const teamId = (await it.post("/api/teams").send({ name: `Team ${marker}` }).expect(201)).body.id;
    const procurementId = (
      await admin
        .post("/api/procurement")
        .send({
          category: "structural",
          description: `Steel ${marker}`,
          projectId,
          quantity: 1,
          unit: "t",
        })
        .expect(201)
    ).body.id;

    return {
      tenant,
      app,
      marker,
      admin,
      adminCookie,
      it,
      userIds,
      itEmail,
      hrEmail,
      employeeId,
      projectId,
      certTypeId,
      certId,
      equipmentId,
      procurementId,
      teamId,
    };
  }

  let a: Side;
  let b: Side;

  beforeAll(async () => {
    a = await setUp(await tenantBySubdomain("pilot"));
    b = await setUp(await ensureTenant("demo", "Demo"));
  });

  afterAll(async () => {
    for (const side of [a, b]) {
      if (!side) continue;
      await as(side, async () => {
        // Deleting these also deletes their records, links and logs
        await db.delete(schema.procurementItems).where(inArray(schema.procurementItems.id, [side.procurementId]));
        await db.delete(schema.equipment).where(inArray(schema.equipment.id, [side.equipmentId]));
        await db.delete(schema.employees).where(inArray(schema.employees.id, [side.employeeId]));
        await db.delete(schema.projects).where(inArray(schema.projects.id, [side.projectId]));
        await db.delete(schema.certifications).where(inArray(schema.certifications.id, [side.certTypeId]));
        await db.delete(schema.users).where(inArray(schema.users.id, side.userIds));
        await db.delete(schema.teams).where(inArray(schema.teams.id, [side.teamId]));
      });
    }
    await pool.end();
  });

  it("the same email signs in to each tenant as a different account", async () => {
    const meA = (await a.admin.get("/api/auth/me").expect(200)).body;
    const meB = (await b.admin.get("/api/auth/me").expect(200)).body;
    expect(meA.email).toBe(sharedEmail);
    expect(meB.email).toBe(sharedEmail);
    expect(meA.id).not.toBe(meB.id);
  });

  it("lists never contain the other tenant's rows", async () => {
    const adminPaths = [
      "/api/employees",
      "/api/certification-types",
      "/api/employee-certificates",
      "/api/company-certificates",
      "/api/projects",
      "/api/equipment",
      "/api/procurement",
      "/api/compliance/items",
      "/api/compliance/summary",
      "/api/notifications/log",
    ];
    for (const [self, other] of [
      [a, b],
      [b, a],
    ]) {
      for (const path of adminPaths) {
        const body = JSON.stringify((await self.admin.get(path).expect(200)).body);
        expect(body, `${self.marker} ${path}`).not.toContain(other.marker);
      }
      for (const path of ["/api/users", "/api/audit-logs?limit=200"]) {
        const body = JSON.stringify((await self.it.get(path).expect(200)).body);
        expect(body, `${self.marker} ${path}`).toContain(self.marker);
        expect(body, `${self.marker} ${path}`).not.toContain(other.marker);
      }
    }
  });

  // As a tenant admin, who holds every permission: confined to their own tenant
  it("the other tenant's ids are not found, for reads and writes", async () => {
    const checks: [string, string][] = [
      ["get", `/api/employees/${b.employeeId}`],
      ["patch", `/api/employees/${b.employeeId}`],
      ["delete", `/api/employees/${b.employeeId}`],
      ["get", `/api/employee-certificates/${b.certId}/file`],
      ["delete", `/api/employee-certificates/${b.certId}`],
      ["patch", `/api/certification-types/${b.certTypeId}`],
      ["delete", `/api/certification-types/${b.certTypeId}`],
      ["patch", `/api/projects/${b.projectId}`],
      ["delete", `/api/projects/${b.projectId}`],
      ["patch", `/api/equipment/${b.equipmentId}`],
      ["delete", `/api/equipment/${b.equipmentId}`],
      ["patch", `/api/procurement/${b.procurementId}`],
      ["delete", `/api/procurement/${b.procurementId}`],
      ["patch", `/api/teams/${b.teamId}`],
      ["delete", `/api/teams/${b.teamId}`],
    ];
    for (const [method, path] of checks) {
      const req = a.it[method as "get" | "patch" | "delete"](path);
      const res = method === "patch" ? await req.send({ name: "hijacked" }) : await req;
      expect(res.status, `${method} ${path}`).toBe(404);
    }
    for (const path of [`/api/users/${b.userIds[0]}`, `/api/users/${b.userIds[0]}/deactivate`]) {
      const res = path.endsWith("deactivate")
        ? await a.it.post(path)
        : await a.it.patch(path).send({ name: "hijacked" });
      expect(res.status, path).toBe(404);
    }
    // Another tenant's team can't be joined or get reminders
    await a.it.patch(`/api/users/${a.userIds[0]}`).send({ teamIds: [b.teamId] }).expect(400);
    await a.it.patch("/api/settings").send({ employeeTeamId: b.teamId }).expect(400);

    // Tenant B's data is untouched
    expect((await b.admin.get(`/api/employees/${b.employeeId}`).expect(200)).body.name).toBe(
      `Worker ${b.marker}`
    );
    await b.admin.get(`/api/employee-certificates/${b.certId}/file`).expect(200);
    const users = (await b.it.get("/api/users").expect(200)).body as { id: number; status: string }[];
    expect(users.find((u) => u.id === b.userIds[0])?.status).toBe("active");
  });

  it("records can't reference the other tenant's rows", async () => {
    const cert = await a.admin
      .post("/api/employee-certificates")
      .field("employeeId", b.employeeId)
      .field("certificationId", a.certTypeId)
      .field("issueDate", "2026-01-01");
    expect(cert.status).toBe(400);
    const certType = await a.admin
      .post("/api/employee-certificates")
      .field("employeeId", a.employeeId)
      .field("certificationId", b.certTypeId)
      .field("issueDate", "2026-01-01");
    expect(certType.status).toBe(400);
    await a.admin
      .post(`/api/projects/${a.projectId}/employees`)
      .send({ employeeId: b.employeeId })
      .expect(400);
    await a.admin
      .post("/api/equipment")
      .field("name", "x")
      .field("category", "other")
      .field("projectId", b.projectId)
      .field("nextInspectionDate", "2030-01-01")
      .expect(400);

    // Below the API: the composite foreign keys reject it even if a service check were missing
    await expect(
      as(a, () =>
        db.insert(schema.employeeCertifications).values({
          employeeId: b.employeeId,
          certificationId: a.certTypeId,
          issueDate: "2026-01-01",
          expiryDate: "2027-01-01",
        })
      )
    ).rejects.toThrow();
  });

  it("a session only works on the tenant that issued it", async () => {
    await request(b.app).get("/api/auth/me").set("Cookie", a.adminCookie).expect(401);
    await request(a.app).get("/api/auth/me").set("Cookie", a.adminCookie).expect(200);

    // The half-finished admin sign-in (password done, code pending) is tenant-bound too
    const step = await request(a.app)
      .post("/api/auth/login")
      .send({ email: a.itEmail, password })
      .expect(200);
    const twoFactorCookie = String(step.headers["set-cookie"]).split(";")[0];
    await request(b.app)
      .post("/api/auth/mfa/verify")
      .set("Cookie", twoFactorCookie)
      .send({ code: "123456" })
      .expect(401);
  });

  it("credentials only work on their own tenant", async () => {
    const res = await request(b.app)
      .post("/api/auth/login")
      .send({ email: a.itEmail, password });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe("Invalid email or password");
  });

  it("keys are unique per tenant, not globally", async () => {
    // P-<tag> already exists in both tenants (set up above); a duplicate within one is still refused
    await a.admin.post("/api/projects").send({ code: `P-${tag}`, name: "dup" }).expect(409);

    // Emails are unique per tenant regardless of case. This one is caught by the
    // database, not the service, so the request's transaction aborts: still a clean 409
    const dup = await a.it
      .post("/api/users")
      .send({ name: "Dup", email: sharedEmail.toUpperCase(), role: "user" });
    expect(dup.status).toBe(409);
    await a.it.get("/api/users").expect(200);
  });

  it("reminders use only the tenant's own records, users and link", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    try {
      for (const [self, other] of [
        [a, b],
        [b, a],
      ]) {
        fetchMock.mockClear();
        await as(self, () => runExpiryNotificationScan(self.tenant));
        const emails = fetchMock.mock.calls.map(
          (c) =>
            JSON.parse((c as unknown as [string, { body: string }])[1].body) as {
              to: string;
              subject: string;
              html: string;
            }
        );
        const ours = emails.filter((e) => e.subject.includes(self.marker));
        expect(ours.length, self.marker).toBeGreaterThan(0);
        expect(ours.map((e) => e.to)).toContain(self.hrEmail);
        expect(ours[0].html).toContain(tenantUrl(self.tenant.subdomain));
        for (const e of emails) {
          expect(e.to).not.toBe(other.hrEmail);
          expect(e.subject).not.toContain(other.marker);
          expect(e.html).not.toContain(tenantUrl(other.tenant.subdomain));
        }
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("unknown, bare and suspended hosts get no tenant", async () => {
    const unknown = await request(onTenant(base, `nope-${tag}`)).get("/api/auth/me");
    expect(unknown.status).toBe(404);
    expect(unknown.body.error).toBe("Unknown tenant");
    await request(base).get("/api/auth/me").set("Host", "localhost:5173").expect(404);

    await ensureTenant("suspended-test", "Suspended", "suspended");
    const suspended = await request(onTenant(base, "suspended-test"))
      .post("/api/auth/login")
      .send({ email: sharedEmail, password });
    expect(suspended.status).toBe(403);
  });
});
