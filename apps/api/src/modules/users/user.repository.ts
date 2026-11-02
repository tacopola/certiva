import { and, count, eq, exists, getTableColumns, inArray, ne, db, sql } from "@certiva/db";
import { roles, teamMembers, userRoles, users } from "@certiva/db/schema";
import { ROLE_KEYS, SYSTEM_ROLES, type Permission, type RoleKey } from "@certiva/shared";

type NewUser = typeof users.$inferInsert;

// The user's role key (one per user until custom roles). Written out because
// Drizzle leaves ${users.id} unqualified here, and "id" would then mean roles.id
const roleKey = sql<RoleKey>`(
  select r.key from user_roles ur join roles r on r.id = ur.role_id where ur.user_id = "users"."id"
)`;

const teamIds = sql<number[]>`coalesce((
  select array_agg(tm.team_id order by tm.team_id) from team_members tm where tm.user_id = "users"."id"
), '{}')`;

// Don't select the password hash unless we need it
const publicColumns = {
  id: users.id,
  name: users.name,
  email: users.email,
  role: roleKey,
  teamIds,
  status: users.status,
  lastLoginAt: users.lastLoginAt,
  totpEnabled: users.totpEnabled,
  createdAt: users.createdAt,
};

export type UserStatus = "invited" | "active" | "suspended";

export type PublicUser = {
  id: number;
  name: string;
  email: string;
  role: RoleKey;
  teamIds: number[];
  status: UserStatus;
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

// Every column, including the password hash and encrypted 2FA secret (sign-in only)
const allColumns = { ...getTableColumns(users), role: roleKey };

export async function findByIdWithSecret(id: number) {
  const [row] = await db.select(allColumns).from(users).where(eq(users.id, id));
  return row;
}

// Emails match case-insensitively, like the unique index
const emailIs = (email: string) => sql`lower(${users.email}) = lower(${email})`;

export async function findByEmail(email: string) {
  const [row] = await db.select(publicColumns).from(users).where(emailIs(email));
  return row;
}

// Includes the password hash (login only)
export async function findByEmailWithPassword(email: string) {
  const [row] = await db.select(allColumns).from(users).where(emailIs(email));
  return row;
}

export async function emailTaken(email: string, exceptId?: number): Promise<boolean> {
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .where(exceptId ? and(emailIs(email), ne(users.id, exceptId)) : emailIs(email));
  return Boolean(row);
}

export async function countActiveWithRole(role: RoleKey): Promise<number> {
  const [{ n }] = await db
    .select({ n: count() })
    .from(users)
    .where(and(sql`${roleKey} = ${role}`, eq(users.status, "active")));
  return n;
}

const rolesWith = (permission: Permission) =>
  ROLE_KEYS.filter((k) => SYSTEM_ROLES[k].permissions.includes(permission));

// Active users who can see records, in the team if one is given (null = everyone)
export function listReminderRecipients(teamId: number | null): Promise<{ email: string }[]> {
  return db
    .select({ email: users.email })
    .from(users)
    .where(
      and(
        eq(users.status, "active"),
        inArray(roleKey, rolesWith("records.read")),
        teamId === null
          ? undefined
          : exists(
              db
                .select({ one: sql`1` })
                .from(teamMembers)
                .where(and(eq(teamMembers.teamId, teamId), eq(teamMembers.userId, users.id)))
            )
      )
    );
}

export async function create({
  role,
  teamIds = [],
  ...values
}: NewUser & { role: RoleKey; teamIds?: number[] }): Promise<PublicUser> {
  const [{ id }] = await db.insert(users).values(values).returning({ id: users.id });
  await setRole(id, role);
  await setTeams(id, teamIds);
  return (await findById(id))!;
}

export async function setRole(userId: number, role: RoleKey) {
  const [{ id: roleId }] = await db.select({ id: roles.id }).from(roles).where(eq(roles.key, role));
  await db
    .insert(userRoles)
    .values({ userId, roleId })
    .onConflictDoUpdate({ target: userRoles.userId, set: { roleId } });
}

export async function setTeams(userId: number, ids: number[]) {
  await db.delete(teamMembers).where(eq(teamMembers.userId, userId));
  if (ids.length) await db.insert(teamMembers).values(ids.map((teamId) => ({ teamId, userId })));
}

export async function update(
  id: number,
  values: Partial<NewUser>
): Promise<PublicUser | undefined> {
  const [row] = await db.update(users).set(values).where(eq(users.id, id)).returning({ id: users.id });
  return row && findById(id);
}

export async function remove(id: number): Promise<boolean> {
  const rows = await db.delete(users).where(eq(users.id, id)).returning({ id: users.id });
  return rows.length > 0;
}
