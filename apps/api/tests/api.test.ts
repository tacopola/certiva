// API tests against a real Postgres database, as tenant "pilot" (tenant #1 from migration 0015).
// Run: TEST_DATABASE_URL=postgres://certiva_app:...@.../certiva_test pnpm test
// Use a throwaway database that's been migrated (pnpm db:migrate).
// Never point it at production: the reminder test marks reminders as sent for every pilot record.
import crypto from "node:crypto";
import fs from "node:fs/promises";
import { Secret, TOTP } from "otpauth";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const enabled = Boolean(process.env.TEST_DATABASE_URL);

describe.skipIf(!enabled)("API", async () => {
  const { createApp } = await import("../src/app");
  const { db, pool, inArray, withTenant } = await import("@certiva/db");
  const { onTenant, tenantBySubdomain } = await import("./helpers");
  const { runExpiryNotificationScan } =
    await import("../src/modules/notifications/notification.service");
  const schema = await import("@certiva/db/schema");
  const userRepository = await import("../src/modules/users/user.repository");
  const { hashPassword } = await import("../src/lib/passwords");
  const { lastEmailTo, tokenIn } = await import("./outbox");
  // Department access comes from lib/departments.ts
  const { canAccess } = await import("../src/lib/departments");
  const hrHasAdministrative = canAccess("hr", "administrative");
  const hrHasProcurement = canAccess("hr", "procurement");

  const app = onTenant(createApp(), "pilot");
  const pilot = await tenantBySubdomain("pilot");
  // Direct DB access outside a request needs the tenant, like the API itself
  const asPilot = <T>(fn: () => Promise<T>) => withTenant(pilot.id, fn);
  const scan = () => asPilot(() => runExpiryNotificationScan(pilot));
  const tag = crypto.randomUUID().slice(0, 8);
  const password = "password123";
  const emailFor = (role: string) => `${role}-${tag}@test.local`;
  const created = {
    users: [] as number[],
    employees: [] as number[],
    certTypes: [] as number[],
    projects: [] as number[],
    equipment: [] as number[],
  };

  type Agent = ReturnType<typeof request.agent>;
  let admin: Agent;
  let hr: Agent;
  let itAgent: Agent;

  async function signIn(email: string) {
    const agent = request.agent(app);
    await agent.post("/api/auth/login").send({ email, password }).expect(200);
    return agent;
  }

  // IT logs in with a password, then a 2FA code
  const totpSecrets = new Map<string, string>();
  const codeFor = (email: string) =>
    new TOTP({ secret: Secret.fromBase32(totpSecrets.get(email)!) }).generate();

  async function signInIt(email: string) {
    const agent = request.agent(app);
    const res = await agent.post("/api/auth/it-login").send({ email, password }).expect(200);
    if (res.body.step === "setup") totpSecrets.set(email, res.body.secret);
    await agent
      .post("/api/auth/mfa/verify")
      .send({ code: codeFor(email) })
      .expect(200);
    return agent;
  }

  beforeAll(async () => {
    const passwordHash = await hashPassword(password);
    for (const role of ["admin", "hr", "it"] as const) {
      const u = await asPilot(() =>
        userRepository.create({ name: `Test ${role}`, email: emailFor(role), role, passwordHash })
      );
      created.users.push(u.id);
    }
    admin = await signIn(emailFor("admin"));
    hr = await signIn(emailFor("hr"));
    itAgent = await signInIt(emailFor("it"));
  });

  afterAll(async () => {
    // Deleting these also deletes their records and logs
    const del = async (
      table:
        | typeof schema.employees
        | typeof schema.certifications
        | typeof schema.projects
        | typeof schema.equipment
        | typeof schema.users,
      ids: number[]
    ) => {
      if (ids.length) await asPilot(() => db.delete(table).where(inArray(table.id, ids)));
    };
    await del(schema.equipment, created.equipment);
    await del(schema.employees, created.employees);
    await del(schema.projects, created.projects);
    await del(schema.certifications, created.certTypes);
    await del(schema.users, created.users);
    await fs.rm("./uploads-test", { recursive: true, force: true });
    await pool.end();
  });

  describe("auth & portals", () => {
    it("rejects malformed credentials with the login form's message", async () => {
      const res = await request(app).post("/api/auth/login").send({ email: "nope", password: "x" });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("Enter a valid email and password (min 8 characters).");
    });

    it("rejects a wrong password without revealing whether the account exists", async () => {
      const res = await request(app)
        .post("/api/auth/login")
        .send({ email: emailFor("admin"), password: "wrong-password" });
      expect(res.status).toBe(401);
      expect(res.body.error).toBe("Invalid email or password");
    });

    it("keeps IT and staff on their own sign-in pages", async () => {
      const staffAsIt = await request(app)
        .post("/api/auth/it-login")
        .send({ email: emailFor("admin"), password });
      expect(staffAsIt.status).toBe(403);
      const itAsStaff = await request(app)
        .post("/api/auth/login")
        .send({ email: emailFor("it"), password });
      expect(itAsStaff.status).toBe(403);
      expect(itAsStaff.body.error).toMatch(/\/it\/login/);
    });

    it("/me returns the current user; logout clears the cookie", async () => {
      const agent = await signIn(emailFor("hr"));
      expect((await agent.get("/api/auth/me").expect(200)).body).toMatchObject({
        email: emailFor("hr"),
        role: "hr",
      });
      await agent.post("/api/auth/logout").expect(204);
      await agent.get("/api/auth/me").expect(401);
    });

    it("requires a session for every module", async () => {
      for (const path of [
        "/api/employees",
        "/api/users",
        "/api/compliance/summary",
        "/api/audit-logs",
      ]) {
        expect((await request(app).get(path)).status).toBe(401);
      }
    });

    it("returns JSON 404 for unknown API routes", async () => {
      const res = await admin.get("/api/does-not-exist");
      expect(res.status).toBe(404);
      expect(res.body.error).toBeDefined();
    });
  });

  describe("department permissions", () => {
    it("IT can't reach the compliance app", async () => {
      for (const path of [
        "/api/employees",
        "/api/employee-certificates",
        "/api/compliance/summary",
        "/api/projects",
      ]) {
        expect((await itAgent.get(path)).status).toBe(403);
      }
    });

    it("only IT manages accounts and reads the audit log", async () => {
      for (const agent of [admin, hr]) {
        expect((await agent.get("/api/users")).status).toBe(403);
        expect((await agent.get("/api/audit-logs")).status).toBe(403);
      }
      await itAgent.get("/api/users").expect(200);
    });

    it("HR's access to Administrative and Procurement follows lib/departments.ts", async () => {
      const administrative = hrHasAdministrative ? 200 : 403;
      for (const path of ["/api/company-certificates", "/api/equipment"]) {
        expect((await hr.get(path)).status).toBe(administrative);
      }
      expect((await hr.get("/api/procurement")).status).toBe(hrHasProcurement ? 200 : 403);
      const ct = await hr
        .post("/api/certification-types")
        .send({ name: `HR type ${tag}`, validityMonths: 1 });
      expect(ct.status).toBe(hrHasAdministrative ? 201 : 403);
      if (ct.status === 201) created.certTypes.push(ct.body.id);
      // Lookups every staff role needs
      await hr.get("/api/certification-types").expect(200);
      await hr.get("/api/projects").expect(200);
    });
  });

  describe("IT account provisioning", () => {
    let userId: number;
    const email = `new-${tag}@test.local`;

    it("invites accounts, which set their own password, and rejects duplicate emails", async () => {
      const res = await itAgent
        .post("/api/users")
        .send({ name: "New User", email, role: "hr" })
        .expect(201);
      userId = res.body.id;
      created.users.push(userId);
      expect(res.body).toMatchObject({ status: "invited", role: "hr", inviteSent: true });
      expect(res.body.passwordHash).toBeUndefined();
      expect(
        (await itAgent.post("/api/users").send({ name: "Dup", email, role: "hr" })).status
      ).toBe(409);
      await itAgent.post("/api/users").send({ name: "x", email: "bad", role: "hr" }).expect(400);

      // No password yet, so no sign-in until the invite is accepted
      await request(app).post("/api/auth/login").send({ email, password }).expect(401);
      const token = tokenIn(lastEmailTo(email));
      await request(app)
        .post("/api/auth/invite/accept")
        .send({ token, password: "too-short" })
        .expect(400);
      await request(app)
        .post("/api/auth/invite/accept")
        .send({ token, password: "newpassword456" })
        .expect(204);
      await request(app)
        .post("/api/auth/invite/accept")
        .send({ token, password: "another-password" })
        .expect(400);
      await request(app)
        .post("/api/auth/login")
        .send({ email, password: "newpassword456" })
        .expect(200);
    });

    it("resets passwords by emailing a link, never by setting one", async () => {
      const before = request.agent(app);
      await before.post("/api/auth/login").send({ email, password: "newpassword456" }).expect(200);
      await itAgent.post(`/api/users/${userId}/send-password-reset`).expect(200);
      const token = tokenIn(lastEmailTo(email));
      await request(app)
        .post("/api/auth/password/reset")
        .send({ token, password: "temporary-password-1" })
        .expect(204);
      // A new password signs out every device
      await before.get("/api/auth/me").expect(401);
      await request(app)
        .post("/api/auth/password/reset")
        .send({ token, password: "temporary-password-2" })
        .expect(400);
      // Back to the password the later tests use
      await itAgent.post(`/api/users/${userId}/send-password-reset`).expect(200);
      await request(app)
        .post("/api/auth/password/reset")
        .send({ token: tokenIn(lastEmailTo(email)), password: "newpassword456" })
        .expect(204);
      await request(app)
        .post("/api/auth/login")
        .send({ email, password: "newpassword456" })
        .expect(200);
    });

    it("deactivation blocks sign-in and ends existing sessions immediately", async () => {
      const session = request.agent(app);
      await session.post("/api/auth/login").send({ email, password: "newpassword456" }).expect(200);
      await session.get("/api/employees").expect(200);

      await itAgent.post(`/api/users/${userId}/deactivate`).expect(200);
      await session.get("/api/employees").expect(401);
      const login = await request(app)
        .post("/api/auth/login")
        .send({ email, password: "newpassword456" });
      expect(login.status).toBe(403);
      expect(login.body.error).toMatch(/deactivated/);

      await itAgent.post(`/api/users/${userId}/activate`).expect(200);
      await request(app)
        .post("/api/auth/login")
        .send({ email, password: "newpassword456" })
        .expect(200);
    });

    it("role changes end existing sessions", async () => {
      const session = request.agent(app);
      await session.post("/api/auth/login").send({ email, password: "newpassword456" }).expect(200);
      await session.get("/api/users").expect(403);
      await itAgent.patch(`/api/users/${userId}`).send({ role: "admin" }).expect(200);
      // New permissions take a fresh sign-in
      await session.get("/api/auth/me").expect(401);
      await session.post("/api/auth/login").send({ email, password: "newpassword456" }).expect(200);
      expect((await session.get("/api/auth/me").expect(200)).body.role).toBe("admin");
    });

    it("protects IT from locking itself out", async () => {
      const self = created.users[2];
      expect((await itAgent.post(`/api/users/${self}/deactivate`)).status).toBe(400);
      expect((await itAgent.delete(`/api/users/${self}`)).status).toBe(400);
      expect((await itAgent.patch(`/api/users/${self}`).send({ role: "admin" })).status).toBe(400);
    });

    it("records account changes and sign-ins in the audit log", async () => {
      const res = await itAgent.get("/api/audit-logs").query({ q: email, limit: 50 }).expect(200);
      const actions = res.body.entries.map((e: { action: string }) => e.action);
      for (const a of [
        "user.create",
        "user.reset_password",
        "user.deactivate",
        "user.activate",
        "user.update",
        "auth.login",
        "auth.login_blocked",
      ]) {
        expect(actions).toContain(a);
      }
      expect(res.body.total).toBeGreaterThanOrEqual(actions.length);
      const filtered = await itAgent
        .get("/api/audit-logs")
        .query({ action: "user.", q: email })
        .expect(200);
      expect(
        filtered.body.entries.every((e: { action: string }) => e.action.startsWith("user."))
      ).toBe(true);
    });

    it("deletes accounts", async () => {
      await itAgent.delete(`/api/users/${userId}`).expect(204);
      await itAgent.delete(`/api/users/${userId}`).expect(404);
    });
  });

  let projectId: number;
  let workerId: number;
  let officeId: number;
  let certTypeId: number;

  describe("projects", () => {
    it("admin creates projects with unique codes and valid dates", async () => {
      const res = await admin
        .post("/api/projects")
        .send({
          code: `P-${tag}`,
          name: "Tower A",
          location: "Jurong",
          startDate: "2026-01-01",
          endDate: "",
        })
        .expect(201);
      projectId = res.body.id;
      created.projects.push(projectId);
      expect(res.body).toMatchObject({ status: "active", endDate: null });
      expect(
        (await admin.post("/api/projects").send({ code: `P-${tag}`, name: "Dup" })).status
      ).toBe(409);
      expect(
        (await admin.patch(`/api/projects/${projectId}`).send({ endDate: "2025-01-01" })).status
      ).toBe(400);
    });
  });

  describe("employees & work passes", () => {
    it("HR creates employees, deploys them to a site, and records work passes", async () => {
      const worker = await hr
        .post("/api/employees")
        .send({
          name: `Worker ${tag}`,
          department: "Site",
          email: "",
          employeeType: "worker",
          workPassType: "work_permit",
          nricFin: "G1234567X",
          finExpiry: "2027-01-01",
          workPassNumber: "WP123",
          workPassExpiry: "2020-01-01",
        })
        .expect(201);
      workerId = worker.body.id;
      // NRIC/FIN comes back masked
      expect(worker.body).toMatchObject({ nricFin: "*****567X", finExpiry: "2027-01-01" });
      const office = await hr
        .post("/api/employees")
        .send({ name: `Office ${tag}`, employeeType: "office_staff", workPassType: "" })
        .expect(201);
      officeId = office.body.id;
      created.employees.push(workerId, officeId);
      expect(office.body.workPassType).toBeNull();

      // On two sites at once
      const second = await admin
        .post("/api/projects")
        .send({ code: `Q-${tag}`, name: "Tower B" })
        .expect(201);
      created.projects.push(second.body.id);
      for (const id of [projectId, second.body.id]) {
        await admin
          .post(`/api/projects/${id}/employees`)
          .send({ employeeId: workerId })
          .expect(204);
      }

      const list = (await hr.get("/api/employees?type=worker").expect(200)).body;
      const row = list.find((e: { id: number }) => e.id === workerId);
      expect(row).toMatchObject({ workPassStatus: "expired" });
      expect(row.projects.map((p: { id: number }) => p.id)).toEqual([projectId, second.body.id]);

      // Remove from the second site, the first one stays
      await admin.delete(`/api/projects/${second.body.id}/employees/${workerId}`).expect(204);
      const profile = (await hr.get(`/api/employees/${workerId}`).expect(200)).body;
      expect(profile.projects).toEqual([{ id: projectId, code: `P-${tag}`, name: "Tower A" }]);
    });

    it("validates site assignments", async () => {
      const assign = (id: number, employeeId: number) =>
        admin.post(`/api/projects/${id}/employees`).send({ employeeId });
      expect((await assign(projectId, workerId)).status).toBe(409);
      expect((await assign(projectId, 999999999)).body.error).toBe("Invalid employeeId");
      expect((await assign(999999999, workerId)).status).toBe(404);
      await admin.post(`/api/projects/${projectId}/employees`).send({}).expect(400);
      await admin.delete(`/api/projects/${projectId}/employees/${officeId}`).expect(404);
    });

    it("validates references and work pass consistency", async () => {
      await hr.post("/api/employees").send({ name: "No type" }).expect(400);
      await hr
        .patch(`/api/employees/${officeId}`)
        .send({ workPassExpiry: "2027-01-01" })
        .expect(400);
    });

    it("local (citizen / PR) employees keep no pass number or expiry", async () => {
      const res = await hr
        .post("/api/employees")
        .send({
          name: `Local ${tag}`,
          employeeType: "worker",
          workPassType: "local",
          nricFin: "S1234567D",
          finExpiry: "2030-01-01",
          workPassNumber: "WP1",
          workPassExpiry: "2030-01-01",
        })
        .expect(201);
      created.employees.push(res.body.id);
      // NRIC is kept, FIN expiry and work permit are cleared
      expect(res.body).toMatchObject({
        workPassType: "local",
        nricFin: "*****567D",
        finExpiry: null,
        workPassNumber: null,
        workPassExpiry: null,
      });
      await hr
        .patch(`/api/employees/${res.body.id}`)
        .send({ workPassExpiry: "2030-01-01" })
        .expect(400);
    });

    it("clears blank fields", async () => {
      const res = await hr.patch(`/api/employees/${officeId}`).send({ department: "" }).expect(200);
      expect(res.body).toMatchObject({ department: null });
      await hr.patch("/api/employees/999999999").send({ name: "x" }).expect(404);
    });
  });

  describe("certification types & records", () => {
    let recordId: number;

    it("admin maintains the catalog", async () => {
      const res = await admin
        .post("/api/certification-types")
        .send({ name: `Type ${tag}`, issuingBody: "Body", validityMonths: 24 })
        .expect(201);
      certTypeId = res.body.id;
      created.certTypes.push(certTypeId);
      await admin
        .post("/api/certification-types")
        .send({ name: "x", validityMonths: 0 })
        .expect(400);
    });

    it("HR adds employee certificates; expiry computed; file stored", async () => {
      const res = await hr
        .post("/api/employee-certificates")
        .field("employeeId", String(workerId))
        .field("certificationId", String(certTypeId))
        .field("issueDate", "2026-01-15")
        .field("customValidityMonths", "")
        .attach("file", Buffer.from("%PDF-1.4 test"), "cert.pdf")
        .expect(201);
      expect(res.body.expiryDate).toBe("2028-01-15");
      // Saved as employee_certificate_random.ext, not the uploaded name
      expect(res.body.fileUrl).toMatch(new RegExp(`^worker-${tag}_type-${tag}_[0-9a-f]{6}\\.pdf$`));
      recordId = res.body.id;
      const file = await hr.get(`/api/employee-certificates/${recordId}/file`).expect(200);
      expect(file.headers["content-type"]).toBe("application/pdf");
      expect(file.headers["content-disposition"]).toBe(`inline; filename="${res.body.fileUrl}"`);
      expect(
        (
          await hr
            .post("/api/employee-certificates")
            .field("employeeId", String(workerId))
            .field("certificationId", "999999999")
            .field("issueDate", "2026-01-01")
        ).body.error
      ).toBe("Invalid certificationId");
    });

    it("HR deletes employee certificates", async () => {
      await hr.delete(`/api/employee-certificates/${recordId}`).expect(204);
      await hr.delete(`/api/employee-certificates/${recordId}`).expect(404);
    });

    it("admin manages company certificates", async () => {
      const res = await admin
        .post("/api/company-certificates")
        .field("certificationId", String(certTypeId))
        .field("issueDate", "2026-01-01")
        .expect(201);
      expect(res.body.expiryDate).toBe("2028-01-01");
      await admin.delete(`/api/company-certificates/${res.body.id}`).expect(204);
    });
  });

  describe("equipment", () => {
    let equipmentId: number;

    it("creates equipment on a site with an inspection certificate", async () => {
      const res = await admin
        .post("/api/equipment")
        .field("name", `Crane ${tag}`)
        .field("category", "lifting")
        .field("identifier", "TC-01")
        .field("projectId", String(projectId))
        .field("lastInspectionDate", "2025-01-01")
        .field("nextInspectionDate", "2026-01-01")
        .attach("file", Buffer.from("%PDF inspection"), "lm.pdf")
        .expect(201);
      equipmentId = res.body.id;
      created.equipment.push(equipmentId);
      expect(res.body.inspectionFileUrl).toMatch(
        new RegExp(`^crane-${tag}_tc-01_inspection_[0-9a-f]{6}\\.pdf$`)
      );
      await admin.get(`/api/equipment/${equipmentId}/file`).expect(200);
      const list = (await admin.get("/api/equipment").expect(200)).body;
      expect(list.find((e: { id: number }) => e.id === equipmentId)).toMatchObject({
        status: "expired",
        project: { id: projectId },
      });
    });

    it("validates inspection dates", async () => {
      await admin
        .post("/api/equipment")
        .field("name", "x")
        .field("category", "lifting")
        .field("nextInspectionDate", "bad")
        .expect(400);
      await admin
        .patch(`/api/equipment/${equipmentId}`)
        .field("nextInspectionDate", "2024-01-01")
        .expect(400);
    });

    it("shows site stats on projects", async () => {
      // An empty site shouldn't count other sites' rows
      const empty = await admin
        .post("/api/projects")
        .send({ code: `E-${tag}`, name: "Empty site" })
        .expect(201);
      created.projects.push(empty.body.id);
      const emptyStats = (await admin.get("/api/projects").expect(200)).body.find(
        (p: { id: number }) => p.id === empty.body.id
      );
      expect(emptyStats).toMatchObject({
        headcount: 0,
        nonCompliantCount: 0,
        equipmentCount: 0,
        equipmentOverdueCount: 0,
      });

      const project = (await admin.get("/api/projects").expect(200)).body.find(
        (p: { id: number }) => p.id === projectId
      );
      expect(project).toMatchObject({
        headcount: 1,
        nonCompliantCount: 1,
        equipmentCount: 1,
        equipmentOverdueCount: 1,
      });
    });

    it("renewing equipment and work passes restarts reminders", async () => {
      const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
      vi.stubGlobal("fetch", fetchMock);
      try {
        await scan();
        expect((await scan()).sent).toBe(0);

        const subjects = () =>
          fetchMock.mock.calls.map(
            (c) =>
              JSON.parse((c as unknown as [string, { body: string }])[1].body).subject as string
          );
        expect(
          subjects().some((s) => s.includes(`Crane ${tag} (TC-01) inspection is overdue`))
        ).toBe(true);
        expect(subjects().some((s) => s.includes(`Worker ${tag}'s Work Permit has expired`))).toBe(
          true
        );

        // Renewed, but still close enough to be due
        const soon = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
        await admin
          .patch(`/api/equipment/${equipmentId}`)
          .field("lastInspectionDate", "2026-01-01")
          .field("nextInspectionDate", soon)
          .expect(200);
        await hr.patch(`/api/employees/${workerId}`).send({ workPassExpiry: soon }).expect(200);
        const renewed = await scan();
        expect(renewed.sent).toBe(6); // 30/14/7-day tiers for each of the two
      } finally {
        vi.unstubAllGlobals();
      }
    });
  });

  describe("procurement", () => {
    let itemId: number;

    it("records purchases per trade with totals and late flags", async () => {
      const res = await admin
        .post("/api/procurement")
        .send({
          category: "structural",
          description: `Rebar T16 ${tag}`,
          projectId,
          supplier: "Steel Co",
          quantity: "12.5",
          unit: "tonne",
          unitPrice: "980",
          requiredBy: "2020-01-01",
        })
        .expect(201);
      itemId = res.body.id;
      expect(res.body).toMatchObject({
        status: "requested",
        total: 12250,
        late: true,
        quantity: 12.5,
      });

      const structural = (await admin.get("/api/procurement?category=structural").expect(200)).body;
      expect(structural.find((i: { id: number }) => i.id === itemId).project.id).toBe(projectId);
      const electrical = (await admin.get("/api/procurement?category=electrical").expect(200)).body;
      expect(electrical.some((i: { id: number }) => i.id === itemId)).toBe(false);

      const summary = (await admin.get("/api/procurement/summary").expect(200)).body;
      expect(summary.late).toBeGreaterThanOrEqual(1);
      expect(summary.openValue).toBeGreaterThanOrEqual(12250);
    });

    it("validates input", async () => {
      const base = { category: "mechanical", description: "x", quantity: 1, unit: "set" };
      await admin
        .post("/api/procurement")
        .send({ ...base, quantity: 0 })
        .expect(400);
      await admin
        .post("/api/procurement")
        .send({ ...base, category: "plumbing" })
        .expect(400);
      await admin
        .post("/api/procurement")
        .send({ ...base, unitPrice: -1 })
        .expect(400);
      await admin.get("/api/procurement?category=plumbing").expect(400);
      expect(
        (await admin.post("/api/procurement").send({ ...base, projectId: 999999999 })).body.error
      ).toBe("Invalid projectId");
    });

    it("marking delivered records the delivery date and clears the late flag", async () => {
      const res = await admin
        .patch(`/api/procurement/${itemId}`)
        .send({ status: "delivered" })
        .expect(200);
      expect(res.body.deliveredOn).toBe(new Date().toISOString().slice(0, 10));
      expect(res.body.late).toBe(false);
      const log = await itAgent
        .get("/api/audit-logs")
        .query({ action: "procurement.", q: tag })
        .expect(200);
      expect(log.body.entries.map((e: { action: string }) => e.action)).toEqual(
        expect.arrayContaining(["procurement.create", "procurement.update"])
      );
      await admin.delete(`/api/procurement/${itemId}`).expect(204);
      await admin.delete(`/api/procurement/${itemId}`).expect(404);
    });
  });

  describe("IT two-factor sign-in", () => {
    const email = `it2-${tag}@test.local`;

    beforeAll(async () => {
      const passwordHash = await hashPassword(password);
      const u = await asPilot(() =>
        userRepository.create({ name: "Second IT", email, role: "it", passwordHash })
      );
      created.users.push(u.id);
    });

    it("first sign-in enrols an authenticator; no session until the code is entered", async () => {
      const agent = request.agent(app);
      const res = await agent.post("/api/auth/it-login").send({ email, password }).expect(200);
      expect(res.body.step).toBe("setup");
      expect(res.body.qr).toMatch(/^data:image\/png;base64,/);
      totpSecrets.set(email, res.body.secret);
      await agent.get("/api/auth/me").expect(401);

      await agent.post("/api/auth/mfa/verify").send({ code: "12345" }).expect(400);
      const wrong = await agent.post("/api/auth/mfa/verify").send({ code: "000000" });
      expect(wrong.status).toBe(401);
      const done = await agent
        .post("/api/auth/mfa/verify")
        .send({ code: codeFor(email) })
        .expect(200);
      // Setup finishes with one-time recovery codes, shown only now
      expect(done.body.recoveryCodes).toHaveLength(10);
      expect((await agent.get("/api/auth/me").expect(200)).body.email).toBe(email);
    });

    it("later sign-ins only ask for the code (the secret is never sent again)", async () => {
      const res = await request(app)
        .post("/api/auth/it-login")
        .send({ email, password })
        .expect(200);
      expect(res.body).toEqual({ step: "verify" });
      await request(app)
        .post("/api/auth/mfa/verify")
        .send({ code: codeFor(email) })
        .expect(401);
    });

    it("an unreadable 2FA secret gives a clear message, not a server error", async () => {
      await asPilot(async () => {
        const user = (await userRepository.findByEmail(email))!;
        await userRepository.update(user.id, { totpSecret: "not-decryptable" });
      });
      const res = await request(app).post("/api/auth/it-login").send({ email, password });
      expect(res.status).toBe(403);
      expect(res.body.error).toMatch(/reset-2fa/);
    });

    it("IT can reset another account's 2FA; it re-enrols at next sign-in", async () => {
      const users = (await itAgent.get("/api/users").expect(200)).body as {
        id: number;
        email: string;
        totpEnabled: boolean;
      }[];
      const target = users.find((u) => u.email === email)!;
      expect(target.totpEnabled).toBe(true);
      await itAgent.post(`/api/users/${target.id}/reset-2fa`).expect(204);
      const res = await request(app)
        .post("/api/auth/it-login")
        .send({ email, password })
        .expect(200);
      expect(res.body.step).toBe("setup");
      expect(res.body.secret).not.toBe(totpSecrets.get(email));
    });
  });

  describe("employee profile & passports", () => {
    let employeeId: number;

    it("returns one employee with site and statuses", async () => {
      const res = await hr
        .post("/api/employees")
        .send({
          name: `Profile ${tag}`,
          employeeType: "worker",
          workPassType: "s_pass",
          workPassExpiry: "2030-01-01",
          passportExpiry: "2020-01-01",
        })
        .expect(201);
      employeeId = res.body.id;
      created.employees.push(employeeId);
      const profile = (await hr.get(`/api/employees/${employeeId}`).expect(200)).body;
      expect(profile).toMatchObject({
        workPassStatus: "valid",
        passportStatus: "expired",
        projects: [],
      });
      await hr.get("/api/employees/999999999").expect(404);
      expect(
        (await hr.get(`/api/employee-certificates?employeeId=${employeeId}`).expect(200)).body
      ).toEqual([]);
    });

    it("records passport details, issue date before expiry", async () => {
      const res = await hr
        .patch(`/api/employees/${employeeId}`)
        .send({
          passportNumber: " E1234567X ",
          passportNationality: "Bangladesh",
          passportIssueDate: "2010-01-01",
        })
        .expect(200);
      expect(res.body).toMatchObject({
        passportNumber: "E1234567X",
        passportNationality: "Bangladesh",
        passportIssueDate: "2010-01-01",
        passportExpiry: "2020-01-01",
      });
      expect(
        (await hr.patch(`/api/employees/${employeeId}`).send({ passportIssueDate: "2021-01-01" }))
          .body.error
      ).toBe("Passport issue date must be before its expiry");
    });

    it("passports appear in Renewals and get reminder emails", async () => {
      const items = (await hr.get("/api/compliance/items?kinds=passport").expect(200)).body as {
        id: number;
        kind: string;
      }[];
      expect(items.some((i) => i.id === employeeId && i.kind === "passport")).toBe(true);

      // Mail is down: nothing is logged, so it retries next scan
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => new Response("down", { status: 503 }))
      );
      try {
        expect((await scan()).sent).toBe(0);
      } finally {
        vi.unstubAllGlobals();
      }

      const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
      vi.stubGlobal("fetch", fetchMock);
      try {
        expect((await scan()).sent).toBeGreaterThan(0);
        const subjects = fetchMock.mock.calls.map(
          (c) => JSON.parse((c as unknown as [string, { body: string }])[1].body).subject as string
        );
        expect(subjects).toContain(`Action required: Profile ${tag}'s passport has expired`);
        expect((await scan()).sent).toBe(0);
      } finally {
        vi.unstubAllGlobals();
      }
    });
  });

  describe("spreadsheet import", () => {
    it("imports employees (incl. local and passport) all-or-nothing", async () => {
      const rows = [
        {
          name: `Imp A ${tag}`,
          employeeType: "worker",
          workPassType: "work_permit",
          workPassNumber: "WP9",
          workPassExpiry: "2031-01-01",
          passportExpiry: "2032-01-01",
        },
        { name: `Imp B ${tag}`, employeeType: "office_staff", workPassType: "local" },
      ];
      await hr.post("/api/employees/import").send({ rows }).expect(201);
      const list = (await hr.get("/api/employees").expect(200)).body as {
        id: number;
        name: string;
      }[];
      for (const e of list.filter((e) => e.name.endsWith(tag) && e.name.startsWith("Imp"))) {
        created.employees.push(e.id);
      }
      expect(list.filter((e) => e.name.startsWith("Imp") && e.name.endsWith(tag))).toHaveLength(2);

      const dup = await hr
        .post("/api/employees/import")
        .send({ rows: [{ name: `Imp C ${tag}`, employeeType: "worker" }, rows[0]] });
      expect(dup.status).toBe(400);
      expect(dup.body.error).toMatch(/Nothing was imported\. Row 3: an employee named/);
      expect(list.some((e) => e.name === `Imp C ${tag}`)).toBe(false);

      const bad = await hr
        .post("/api/employees/import")
        .send({ rows: [{ name: "x", employeeType: "bogus" }] });
      expect(bad.status).toBe(400);
      expect(bad.body.details[0].path).toBe("rows.0.employeeType");
    });

    it("imports certificates by employee and certification name", async () => {
      const res = await hr
        .post("/api/employee-certificates/import")
        .send({
          rows: [
            { employee: `imp a ${tag}`, certification: `Type ${tag}`, issueDate: "2026-02-01" },
          ],
        })
        .expect(201);
      expect(res.body.imported).toBe(1);
      const unknown = await hr.post("/api/employee-certificates/import").send({
        rows: [{ employee: "Nobody", certification: `Type ${tag}`, issueDate: "2026-02-01" }],
      });
      expect(unknown.body.error).toMatch(/Row 2: no employee named "Nobody"/);
    });

    it("imports equipment / machines with sites by project code", async () => {
      const res = await admin
        .post("/api/equipment/import")
        .send({
          rows: [
            {
              name: `Imp crane ${tag}`,
              category: "lifting",
              site: `P-${tag}`,
              nextInspectionDate: "2027-01-01",
            },
          ],
        })
        .expect(201);
      expect(res.body.imported).toBe(1);
      const list = (await admin.get("/api/equipment").expect(200)).body as {
        id: number;
        name: string;
        projectId: number;
      }[];
      const crane = list.find((e) => e.name === `Imp crane ${tag}`)!;
      created.equipment.push(crane.id);
      expect(crane.projectId).toBe(projectId);
      const bad = await admin.post("/api/equipment/import").send({
        rows: [{ name: "x", category: "lifting", site: "NOPE", nextInspectionDate: "2027-01-01" }],
      });
      expect(bad.body.error).toMatch(/no project with code "NOPE"/);
    });
  });

  describe("compliance views", () => {
    const hrDepartments = hrHasAdministrative ? ["hr", "administrative"] : ["hr"];

    it("Renewals are scoped to the departments a role can access", async () => {
      const adminItems = (await admin.get("/api/compliance/items?within=60").expect(200)).body as {
        kind: string;
        department: string;
        daysLeft: number;
      }[];
      expect(adminItems.every((i) => i.daysLeft <= 60)).toBe(true);
      expect(adminItems.some((i) => i.kind === "equipment_inspection")).toBe(true);

      const hrItems = (await hr.get("/api/compliance/items").expect(200)).body as {
        department: string;
      }[];
      expect(hrItems.length).toBeGreaterThan(0);
      expect(hrItems.every((i) => hrDepartments.includes(i.department))).toBe(true);
      const hrEquipment = (
        await hr.get("/api/compliance/items?kinds=equipment_inspection").expect(200)
      ).body;
      expect(hrEquipment.length > 0).toBe(hrHasAdministrative);
      await hr.get("/api/compliance/items?kinds=bogus").expect(400);
    });

    it("Overview summary is scoped to the departments a role can access", async () => {
      const a = (await admin.get("/api/compliance/summary").expect(200)).body;
      expect(a.departments.map((d: { department: string }) => d.department)).toEqual([
        "hr",
        "administrative",
      ]);
      expect(a.counts).toHaveProperty("equipment");
      const h = (await hr.get("/api/compliance/summary").expect(200)).body;
      expect(h.departments.map((d: { department: string }) => d.department)).toEqual(hrDepartments);
      expect("equipment" in h.counts).toBe(hrHasAdministrative);
    });

    it("Reminder log is scoped to the departments a role can access", async () => {
      const adminLog = (await admin.get("/api/notifications/log").expect(200)).body as {
        kind: string;
      }[];
      expect(adminLog.some((e) => e.kind === "equipment_inspection")).toBe(true);
      const hrLog = (await hr.get("/api/notifications/log").expect(200)).body as { kind: string }[];
      expect(hrLog.some((e) => e.kind === "work_pass")).toBe(true);
      expect(hrLog.some((e) => e.kind === "equipment_inspection")).toBe(hrHasAdministrative);
    });
  });
});
