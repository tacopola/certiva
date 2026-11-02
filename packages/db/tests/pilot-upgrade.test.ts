// Every Certiva migration must upgrade a database at the pilot app's schema
// (migrations 0000-0014) into tenant #1 without losing data. This is the path
// the pilot's real data takes in the Deployment phase.
// Needs TEST_OWNER_DATABASE_URL: a role that can CREATE DATABASE (local: the compose superuser).
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect } from "../src/client";
import { fieldCipher, nricContext, totpContext } from "../src/crypto";
import { runDataSteps } from "../src/data-steps";

const ownerUrl = process.env.TEST_OWNER_DATABASE_URL;
const MIGRATIONS = path.resolve(import.meta.dirname, "../migrations");
// The last migration of the pilot app (dashboard-company@ad5a0a5)
const PILOT_LAST = 14;

const TABLES = [
  "users",
  "projects",
  "employees",
  "employee_projects",
  "equipment",
  "procurement_items",
  "certifications",
  "employee_certifications",
  "company_certificates",
  "notification_log",
  "company_notification_log",
  "equipment_notification_log",
  "work_pass_notification_log",
  "passport_notification_log",
  "audit_log",
];

// The pilot app encrypted TOTP secrets with a key derived from its JWT_SECRET
const LEGACY_JWT_SECRET = "pilot-jwt-secret";
const TOTP_SECRET = "JBSWY3DPEHPK3PXP";
function legacyEncrypt(base32: string) {
  const key = crypto.createHash("sha256").update(`${LEGACY_JWT_SECRET}:totp`).digest();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(base32, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}
const KEYS = {
  MFA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
  PII_ENCRYPTION_KEY: Buffer.alloc(32, 8).toString("base64"),
  LEGACY_JWT_SECRET,
};

// Rows shaped like the pilot's, using only columns that exist at migration 0014
const PILOT_DATA = `
  insert into users (name, email, password_hash, role, totp_secret, totp_enabled)
    values ('Ada', 'ada@pilot.test', 'hash', 'admin', null, false),
           ('Ivan', 'ivan@pilot.test', 'hash', 'it', '${legacyEncrypt(TOTP_SECRET)}', true),
           ('Hana', 'hana@pilot.test', 'hash', 'hr', null, false);
  insert into projects (code, name) values ('P1', 'Site one'), ('P2', 'Site two');
  insert into employees (name, employee_type, work_pass_type, nric_fin, work_pass_expiry, passport_expiry)
    values ('Raj', 'worker', 'work_permit', 'G1234567X', '2026-01-01', '2027-01-01'),
           ('Mei', 'office_staff', 'local', 'S1234567D', null, null);
  insert into employee_projects (employee_id, project_id) values (1, 1), (1, 2), (2, 1);
  insert into equipment (name, category, project_id, next_inspection_date)
    values ('Crane', 'lifting', 1, '2026-06-01');
  insert into procurement_items (category, description, project_id, quantity, unit)
    values ('structural', 'Steel', 1, 2, 't');
  insert into certifications (name, validity_months) values ('OSHA 30', 36);
  insert into employee_certifications (employee_id, certification_id, issue_date, expiry_date)
    values (1, 1, '2024-01-01', '2027-01-01');
  insert into company_certificates (certification_id, issue_date, expiry_date)
    values (1, '2024-01-01', '2027-01-01');
  insert into notification_log (employee_cert_id, notification_type) values (1, '30_day');
  insert into company_notification_log (company_cert_id, notification_type) values (1, '30_day');
  insert into equipment_notification_log (equipment_id, expiry_date, notification_type)
    values (1, '2026-06-01', '30_day');
  insert into work_pass_notification_log (employee_id, expiry_date, notification_type)
    values (1, '2026-01-01', 'expired');
  insert into passport_notification_log (employee_id, expiry_date, notification_type)
    values (1, '2027-01-01', '30_day');
  insert into audit_log (actor_id, actor_email, action, summary)
    values (1, 'ada@pilot.test', 'employee.create', 'Added employee Raj');
`;

// A copy of the migrations folder that stops at the pilot's last migration
async function pilotMigrations(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "certiva-pilot-"));
  const journal = JSON.parse(await fs.readFile(path.join(MIGRATIONS, "meta/_journal.json"), "utf8"));
  journal.entries = journal.entries.filter((e: { idx: number }) => e.idx <= PILOT_LAST);
  await fs.mkdir(path.join(dir, "meta"));
  await fs.writeFile(path.join(dir, "meta/_journal.json"), JSON.stringify(journal));
  for (const e of journal.entries as { tag: string }[]) {
    await fs.copyFile(path.join(MIGRATIONS, `${e.tag}.sql`), path.join(dir, `${e.tag}.sql`));
  }
  return dir;
}

describe.skipIf(!ownerUrl)("pilot upgrade", () => {
  const scratch = `certiva_upgrade_${crypto.randomUUID().slice(0, 8)}`;
  const scratchUrl = () => {
    const url = new URL(ownerUrl!);
    url.pathname = `/${scratch}`;
    return url.toString();
  };
  const admin = new pg.Client({ connectionString: ownerUrl });

  beforeAll(async () => {
    await admin.connect();
    await admin.query(`create database ${scratch}`);
  });

  afterAll(async () => {
    await admin.query(`drop database if exists ${scratch} with (force)`);
    await admin.end();
  });

  it("turns a pilot database into tenant #1 with every row kept", async () => {
    const { db, pool } = connect(scratchUrl());
    const counts = async () => {
      const result: Record<string, number> = {};
      for (const t of TABLES) {
        result[t] = Number((await pool.query(`select count(*) from ${t}`)).rows[0].count);
      }
      return result;
    };
    try {
      await migrate(db, { migrationsFolder: await pilotMigrations() });
      await pool.query(PILOT_DATA);
      const before = await counts();
      expect(Object.values(before).every((n) => n > 0)).toBe(true);

      await migrate(db, { migrationsFolder: MIGRATIONS });
      // Without the keys the data steps refuse rather than guess
      await expect(runDataSteps(db, {})).rejects.toThrow(/PII_ENCRYPTION_KEY must be set/);
      expect(await runDataSteps(db, KEYS)).toEqual({ nricEncrypted: 2, totpReencrypted: 1 });
      // Idempotent
      expect(await runDataSteps(db, KEYS)).toEqual({ nricEncrypted: 0, totpReencrypted: 0 });

      expect(await counts()).toEqual(before);
      const tenants = await pool.query("select id, subdomain, status from tenants");
      expect(tenants.rows).toEqual([{ id: "1", subdomain: "pilot", status: "active" }]);
      for (const t of TABLES) {
        const { rows } = await pool.query(
          `select count(*)::int as n from ${t} where tenant_id is distinct from 1`
        );
        expect(rows[0].n, t).toBe(0);
      }
      // NRIC/FIN: encrypted, plaintext gone, same value when decrypted
      const raj = await pool.query("select nric_fin, nric_fin_enc from employees where id = 1");
      expect(raj.rows[0].nric_fin).toBeNull();
      expect(fieldCipher(KEYS.PII_ENCRYPTION_KEY).decrypt(raj.rows[0].nric_fin_enc, nricContext(1))).toBe(
        "G1234567X"
      );
      // TOTP: re-encrypted with the new key, same secret (the authenticator app keeps working)
      const ivan = await pool.query("select totp_secret, status from users where email = 'ivan@pilot.test'");
      expect(ivan.rows[0].status).toBe("active");
      expect(fieldCipher(KEYS.MFA_ENCRYPTION_KEY).decrypt(ivan.rows[0].totp_secret, totpContext(1))).toBe(
        TOTP_SECRET
      );

      // Roles and teams (0018): it -> Tenant admin; admin and hr -> User in their team
      const access = await pool.query(`
        select u.email, r.key as role, coalesce(string_agg(t.name, ','), '') as teams
        from users u
        join user_roles ur on ur.user_id = u.id join roles r on r.id = ur.role_id
        left join team_members tm on tm.user_id = u.id left join teams t on t.id = tm.team_id
        group by u.email, r.key order by u.email`);
      expect(access.rows).toEqual([
        { email: "ada@pilot.test", role: "user", teams: "Administrative" },
        { email: "hana@pilot.test", role: "user", teams: "HR" },
        { email: "ivan@pilot.test", role: "tenant_admin", teams: "" },
      ]);
      const routing = await pool.query(`
        select e.name as employee_team, c.name as company_team from tenant_settings s
        join teams e on e.id = s.employee_team_id join teams c on c.id = s.company_team_id`);
      expect(routing.rows).toEqual([{ employee_team: "HR", company_team: "Administrative" }]);

      // Deleting a site only clears the reference, never tenant_id
      await pool.query("delete from projects where id = 1");
      const crane = await pool.query("select tenant_id, project_id from equipment where id = 1");
      expect(crane.rows[0]).toEqual({ tenant_id: "1", project_id: null });
    } finally {
      await pool.end();
    }
  });
});
