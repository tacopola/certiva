// Row-level security, checked in the database itself. Connects as certiva_app
// (TEST_DATABASE_URL) to a migrated, disposable database.
import { describe, expect, it, afterAll } from "vitest";

const enabled = Boolean(process.env.TEST_DATABASE_URL);

describe.skipIf(!enabled)("row-level security", async () => {
  const { db, eq, platformDb, pool, sql, withTenant } = await import("../src");
  const { certifications, tenants } = await import("../src/schema");

  // Platform tables: no tenant_id and no RLS. Everything else is tenant-owned
  const PLATFORM_TABLES = ["tenants", "platform_admins", "platform_sessions", "platform_audit_log"];
  const PILOT = 1;
  const NO_SUCH_TENANT = 999_999_999;

  afterAll(() => pool.end());

  it("every tenant table has tenant_id NOT NULL, forced RLS and the tenant_isolation policy", async () => {
    const { rows } = await platformDb.execute<{
      table: string;
      rls: boolean;
      forced: boolean;
      policy: boolean;
      tenant_id_not_null: boolean | null;
    }>(sql`
      select c.relname as table,
             c.relrowsecurity as rls,
             c.relforcerowsecurity as forced,
             exists (select 1 from pg_policies p
                     where p.schemaname = 'public' and p.tablename = c.relname
                       and p.policyname = 'tenant_isolation') as policy,
             (select a.attnotnull from pg_attribute a
              where a.attrelid = c.oid and a.attname = 'tenant_id' and not a.attisdropped)
               as tenant_id_not_null
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r', 'p')`);
    const tenantTables = rows.filter((r) => !PLATFORM_TABLES.includes(r.table));
    expect(tenantTables.length).toBeGreaterThanOrEqual(15);
    const unprotected = tenantTables.filter(
      (r) => !(r.rls && r.forced && r.policy && r.tenant_id_not_null)
    );
    expect(unprotected).toEqual([]);
  });

  it("the app role can't bypass RLS: not a superuser, no BYPASSRLS, owns no tables", async () => {
    const { rows } = await platformDb.execute<{ super: boolean; bypass: boolean; owned: number }>(sql`
      select r.rolsuper as super, r.rolbypassrls as bypass,
             (select count(*)::int from pg_tables
              where schemaname = 'public' and tableowner = current_user) as owned
      from pg_roles r where r.rolname = current_user`);
    expect(rows[0]).toEqual({ super: false, bypass: false, owned: 0 });
  });

  it("rows are visible only inside their tenant, and fail closed without one", async () => {
    const name = `rls-${Date.now()}`;
    const [row] = await withTenant(PILOT, () =>
      db.insert(certifications).values({ name, validityMonths: 12 }).returning()
    );
    try {
      expect(row.tenantId).toBe(PILOT);
      const visible = (tenantId: number) =>
        withTenant(tenantId, () => db.select().from(certifications).where(eq(certifications.name, name)));
      expect(await visible(PILOT)).toHaveLength(1);
      expect(await visible(NO_SUCH_TENANT)).toHaveLength(0);
      // No tenant set at all: nothing, rather than everything
      expect(
        await platformDb.select().from(certifications).where(eq(certifications.name, name))
      ).toHaveLength(0);

      // Writes are checked too
      await expect(
        platformDb.insert(certifications).values({ name: `${name}-x`, validityMonths: 1 })
      ).rejects.toThrow();
      await expect(
        withTenant(PILOT, () =>
          db.update(certifications).set({ tenantId: NO_SUCH_TENANT }).where(eq(certifications.id, row.id))
        )
      ).rejects.toThrow();
      await expect(
        withTenant(PILOT, () =>
          db.insert(certifications).values({ name: `${name}-y`, validityMonths: 1, tenantId: NO_SUCH_TENANT })
        )
      ).rejects.toThrow();
    } finally {
      await withTenant(PILOT, () => db.delete(certifications).where(eq(certifications.id, row.id)));
    }
  });

  it("the tenant-scoped db refuses to run without a tenant", () => {
    expect(() => db.select()).toThrow(/No tenant context/);
  });

  it("the app role can read tenants but not create or change them", async () => {
    expect((await platformDb.select().from(tenants)).length).toBeGreaterThan(0);
    await expect(
      platformDb.insert(tenants).values({ name: "evil", subdomain: `evil-${Date.now()}` })
    ).rejects.toThrow();
    // id -1 matches nothing: the privilege check alone must reject it
    await expect(
      platformDb.update(tenants).set({ status: "suspended" }).where(eq(tenants.id, -1))
    ).rejects.toThrow();
  });
});
