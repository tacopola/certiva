import { count, db, eq, sql } from "@certiva/db";
import { teamMembers, teams } from "@certiva/db/schema";

export function list() {
  return db
    .select({
      id: teams.id,
      name: teams.name,
      memberCount: sql<number>`(select ${count()} from ${teamMembers} where ${teamMembers.teamId} = ${teams.id})::int`,
    })
    .from(teams)
    .orderBy(teams.name);
}

export async function findById(id: number) {
  const [row] = await db.select().from(teams).where(eq(teams.id, id));
  return row;
}

export async function nameTaken(name: string, exceptId?: number) {
  const rows = await db
    .select({ id: teams.id })
    .from(teams)
    .where(sql`lower(${teams.name}) = lower(${name})`);
  return rows.some((r) => r.id !== exceptId);
}

export async function create(name: string) {
  const [row] = await db.insert(teams).values({ name }).returning();
  return row;
}

export async function rename(id: number, name: string) {
  const [row] = await db.update(teams).set({ name }).where(eq(teams.id, id)).returning();
  return row;
}

// Memberships go with it; reminder settings that used it fall back to everyone
export async function remove(id: number) {
  await db.delete(teams).where(eq(teams.id, id));
}
