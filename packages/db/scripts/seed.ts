import "dotenv/config";
import { count, eq } from "drizzle-orm";
import { connect } from "../src/client";
import { systemRoleRows } from "../src/roles";
import { certifications, roles, tenants } from "../src/schema";

// Local development data. Runs as the migration role, which bypasses RLS,
// so every insert sets tenant_id itself
const url = process.env.MIGRATION_DATABASE_URL;
if (!url) throw new Error("MIGRATION_DATABASE_URL must be set");

const SAMPLE_TYPES: Record<string, { name: string; issuingBody: string; validityMonths: number }[]> = {
  pilot: [
    { name: "OSHA 30", issuingBody: "OSHA", validityMonths: 36 },
    { name: "First Aid / CPR", issuingBody: "Red Cross", validityMonths: 24 },
  ],
  demo: [
    { name: "Food Hygiene", issuingBody: "SFA", validityMonths: 60 },
    { name: "Fire Safety Manager", issuingBody: "SCDF", validityMonths: 36 },
  ],
};

async function main() {
  const { db, pool } = connect(url!);
  // tenant #1 (pilot) comes from migration 0015; demo is a second tenant for testing isolation
  await db.insert(tenants).values({ name: "Demo", subdomain: "demo" }).onConflictDoNothing();

  for (const [subdomain, types] of Object.entries(SAMPLE_TYPES)) {
    const [tenant] = await db.select().from(tenants).where(eq(tenants.subdomain, subdomain));
    await db.insert(roles).values(systemRoleRows(tenant.id)).onConflictDoNothing();
    const [{ n }] = await db
      .select({ n: count() })
      .from(certifications)
      .where(eq(certifications.tenantId, tenant.id));
    if (n === 0) {
      await db.insert(certifications).values(types.map((t) => ({ ...t, tenantId: tenant.id })));
    }
  }

  console.log(
    "Seeded tenants pilot and demo with system roles and sample certification types.\n" +
      "Create a service admin with: pnpm --filter @certiva/api platform-admin -- create email \"Full Name\" password,\n" +
      "then sign in at http://admin.certiva.localhost:5174 to create tenants and invite users"
  );
  await pool.end();
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
