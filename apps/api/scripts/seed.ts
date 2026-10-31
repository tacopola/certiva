import { sql, db, pool } from "@certiva/db";
import { certifications } from "@certiva/db/schema";

async function main() {
  const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(certifications);
  if (Number(count) === 0) {
    await db.insert(certifications).values([
      { name: "OSHA 30", issuingBody: "OSHA", validityMonths: 36 },
      { name: "First Aid / CPR", issuingBody: "Red Cross", validityMonths: 24 },
    ]);
  }

  console.log(
    "Seeded sample certification types. Create the first admin with: npm run create-admin"
  );
  await pool.end();
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
