import { and, count, eq, inArray, ne, db } from "@certiva/db";
import { users } from "@certiva/db/schema";
import type { Role } from "../../lib/session";

type NewUser = typeof users.$inferInsert;

// Don't select the password hash unless we need it
const publicColumns = {
  id: users.id,
  name: users.name,
  email: users.email,
  role: users.role,
  active: users.active,
  lastLoginAt: users.lastLoginAt,
  totpEnabled: users.totpEnabled,
  createdAt: users.createdAt,
};

export type PublicUser = {
  id: number;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  lastLoginAt: Date | null;
  totpEnabled: boolean;
  createdAt: Date;
};

export function list(): Promise<PublicUser[]> {
  return db.select(publicColumns).from(users).orderBy(users.id);
}

export async function findById(id: number): Promise<PublicUser | undefined> {
  const [row] = await db.select(publicColumns).from(users).where(eq(users.id, id));
  return row;
}

// Includes the encrypted 2FA secret (2FA step only)
export async function findByIdWithSecret(id: number) {
  const [row] = await db.select().from(users).where(eq(users.id, id));
  return row;
}

export async function findByEmail(email: string) {
  const [row] = await db.select(publicColumns).from(users).where(eq(users.email, email));
  return row;
}

// Includes the password hash (login only)
export async function findByEmailWithPassword(email: string) {
  const [row] = await db.select().from(users).where(eq(users.email, email));
  return row;
}

export async function emailTaken(email: string, exceptId?: number): Promise<boolean> {
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(exceptId ? and(eq(users.email, email), ne(users.id, exceptId)) : eq(users.email, email));
  return Boolean(row);
}

export async function countActiveWithRole(role: Role): Promise<number> {
  const [{ n }] = await db
    .select({ n: count() })
    .from(users)
    .where(and(eq(users.role, role), eq(users.active, true)));
  return n;
}

// Active admin and HR users get the reminders
export function listReminderRecipients(): Promise<{ email: string }[]> {
  return db
    .select({ email: users.email })
    .from(users)
    .where(and(eq(users.active, true), inArray(users.role, ["admin", "hr"])));
}

export async function create(values: NewUser): Promise<PublicUser> {
  const [row] = await db.insert(users).values(values).returning(publicColumns);
  return row;
}

export async function update(
  id: number,
  values: Partial<NewUser>
): Promise<PublicUser | undefined> {
  const [row] = await db.update(users).set(values).where(eq(users.id, id)).returning(publicColumns);
  return row;
}

export async function remove(id: number): Promise<boolean> {
  const rows = await db.delete(users).where(eq(users.id, id)).returning({ id: users.id });
  return rows.length > 0;
}
