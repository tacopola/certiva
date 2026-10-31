import { eq, db } from "@certiva/db";
import { equipment } from "@certiva/db/schema";

type NewEquipment = typeof equipment.$inferInsert;

export function listWithProject() {
  return db.query.equipment.findMany({
    with: { project: { columns: { id: true, code: true, name: true } } },
    orderBy: equipment.nextInspectionDate,
  });
}

export async function findById(id: number) {
  const [row] = await db.select().from(equipment).where(eq(equipment.id, id));
  return row;
}

// One insert, so it's all or nothing
export function createMany(values: NewEquipment[]) {
  return db.insert(equipment).values(values).returning({ id: equipment.id });
}

export async function create(values: NewEquipment) {
  const [row] = await db.insert(equipment).values(values).returning();
  return row;
}

export async function update(id: number, values: Partial<NewEquipment>) {
  const [row] = await db.update(equipment).set(values).where(eq(equipment.id, id)).returning();
  return row;
}

export async function remove(id: number): Promise<boolean> {
  const rows = await db
    .delete(equipment)
    .where(eq(equipment.id, id))
    .returning({ id: equipment.id });
  return rows.length > 0;
}
