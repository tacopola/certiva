import { eq, db } from "@certiva/db";
import { certifications } from "@certiva/db/schema";

// The table is "certifications", the app calls them certification types
type NewCertificationType = typeof certifications.$inferInsert;

export function list() {
  return db.select().from(certifications).orderBy(certifications.id);
}

export async function findById(id: number) {
  const [row] = await db.select().from(certifications).where(eq(certifications.id, id));
  return row;
}

export async function create(values: NewCertificationType) {
  const [row] = await db.insert(certifications).values(values).returning();
  return row;
}

export async function update(id: number, values: Partial<NewCertificationType>) {
  const [row] = await db
    .update(certifications)
    .set(values)
    .where(eq(certifications.id, id))
    .returning();
  return row;
}

export async function remove(id: number): Promise<boolean> {
  const rows = await db
    .delete(certifications)
    .where(eq(certifications.id, id))
    .returning({ id: certifications.id });
  return rows.length > 0;
}
