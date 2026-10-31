import { eq, db } from "@certiva/db";
import { companyCertificates } from "@certiva/db/schema";

type NewCompanyCertificate = typeof companyCertificates.$inferInsert;

export function listWithCertification() {
  return db.query.companyCertificates.findMany({
    with: { certification: true },
    orderBy: companyCertificates.id,
  });
}

export async function findById(id: number) {
  const [row] = await db.select().from(companyCertificates).where(eq(companyCertificates.id, id));
  return row;
}

export async function create(values: NewCompanyCertificate) {
  const [row] = await db.insert(companyCertificates).values(values).returning();
  return row;
}

export async function remove(id: number): Promise<boolean> {
  const rows = await db
    .delete(companyCertificates)
    .where(eq(companyCertificates.id, id))
    .returning({ id: companyCertificates.id });
  return rows.length > 0;
}
