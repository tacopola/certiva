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

// Rows shaped like the pilot's, using only columns that exist at migration 0014
const PILOT_DATA = `
  insert into users (name, email, password_hash, role, totp_secret, totp_enabled)
    values ('Ada', 'ada@pilot.test', 'hash', 'admin', null, false),
           ('Ivan', 'ivan@pilot.test', 'hash', 'it', 'enc', true);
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

      expect(await counts()).toEqual(before);
      const tenants = await pool.query("select id, subdomain, status from tenants");
      expect(tenants.rows).toEqual([{ id: "1", subdomain: "pilot", status: "active" }]);
      for (const t of TABLES) {
        const { rows } = await pool.query(
          `select count(*)::int as n from ${t} where tenant_id is distinct from 1`
        );
        expect(rows[0].n, t).toBe(0);
      }
      // Pilot values survive as they were
      const raj = await pool.query("select nric_fin, work_pass_expiry from employees where id = 1");
      expect(raj.rows[0]).toMatchObject({ nric_fin: "G1234567X" });

      // Deleting a site only clears the reference, never tenant_id
      await pool.query("delete from projects where id = 1");
      const crane = await pool.query("select tenant_id, project_id from equipment where id = 1");
      expect(crane.rows[0]).toEqual({ tenant_id: "1", project_id: null });
    } finally {
      await pool.end();
    }
  });
});
