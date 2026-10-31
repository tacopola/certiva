import { desc, eq, db } from "@certiva/db";
import { procurementItems } from "@certiva/db/schema";
import type { ProcurementCategory } from "./procurement.schema";

type NewProcurementItem = typeof procurementItems.$inferInsert;

export function list(filter: { category?: ProcurementCategory } = {}) {
  return db.query.procurementItems.findMany({
    where: filter.category ? eq(procurementItems.category, filter.category) : undefined,
    with: { project: { columns: { id: true, code: true, name: true } } },
    orderBy: desc(procurementItems.createdAt),
  });
}

export async function findById(id: number) {
  const [row] = await db.select().from(procurementItems).where(eq(procurementItems.id, id));
  return row;
}

export async function create(values: NewProcurementItem) {
  const [row] = await db.insert(procurementItems).values(values).returning();
  return row;
}

export async function update(id: number, values: Partial<NewProcurementItem>) {
  const [row] = await db
    .update(procurementItems)
    .set(values)
    .where(eq(procurementItems.id, id))
    .returning();
  return row;
}

export async function remove(id: number): Promise<boolean> {
  const rows = await db
    .delete(procurementItems)
    .where(eq(procurementItems.id, id))
    .returning({ id: procurementItems.id });
  return rows.length > 0;
}
