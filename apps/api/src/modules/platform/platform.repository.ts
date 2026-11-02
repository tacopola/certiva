import { count, db, desc, eq, sql } from "@certiva/db";
import { platformAdmins, platformAuditLog, platformSessions, tenants } from "@certiva/db/schema";

// Platform tables. Only certiva_platform (the admin host) can read them

type NewAdmin = typeof platformAdmins.$inferInsert;
export type PlatformAdmin = typeof platformAdmins.$inferSelect;

const emailIs = (email: string) => sql`lower(${platformAdmins.email}) = lower(${email})`;

export async function findAdminByEmail(email: string): Promise<PlatformAdmin | undefined> {
  const [row] = await db.select().from(platformAdmins).where(emailIs(email));
  return row;
}

export async function findAdmin(id: number): Promise<PlatformAdmin | undefined> {
  const [row] = await db.select().from(platformAdmins).where(eq(platformAdmins.id, id));
  return row;
}

export async function createAdmin(values: NewAdmin) {
  const [row] = await db.insert(platformAdmins).values(values).returning();
  return row;
}

export async function updateAdmin(id: number, values: Partial<NewAdmin>) {
  await db.update(platformAdmins).set(values).where(eq(platformAdmins.id, id));
}

// Sessions

export async function createSession(values: typeof platformSessions.$inferInsert) {
  await db.insert(platformSessions).values(values);
}

export async function findSession(idHash: string) {
  const [row] = await db.select().from(platformSessions).where(eq(platformSessions.idHash, idHash));
  return row;
}

export async function touchSession(idHash: string, now: Date) {
  await db.update(platformSessions).set({ lastSeenAt: now }).where(eq(platformSessions.idHash, idHash));
}

export async function addMfaAttempt(idHash: string): Promise<number> {
  const [row] = await db
    .update(platformSessions)
    .set({ mfaAttempts: sql`${platformSessions.mfaAttempts} + 1` })
    .where(eq(platformSessions.idHash, idHash))
    .returning({ attempts: platformSessions.mfaAttempts });
  return row?.attempts ?? 0;
}

export async function deleteSession(idHash: string) {
  await db.delete(platformSessions).where(eq(platformSessions.idHash, idHash));
}

export async function deleteAdminSessions(adminId: number) {
  await db.delete(platformSessions).where(eq(platformSessions.adminId, adminId));
}

// Audit (append-only)

export async function insertAudit(values: typeof platformAuditLog.$inferInsert) {
  await db.insert(platformAuditLog).values(values);
}

export async function listAudit(limit: number, offset: number) {
  const [entries, [{ total }]] = await Promise.all([
    db.select().from(platformAuditLog).orderBy(desc(platformAuditLog.id)).limit(limit).offset(offset),
    db.select({ total: count() }).from(platformAuditLog),
  ]);
  return { entries, total };
}

// Tenants

export function listTenants() {
  return db.select().from(tenants).orderBy(tenants.id);
}

export async function findTenant(id: number) {
  const [row] = await db.select().from(tenants).where(eq(tenants.id, id));
  return row;
}

export async function subdomainTaken(subdomain: string) {
  const [row] = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.subdomain, subdomain));
  return Boolean(row);
}

export async function createTenant(values: { name: string; subdomain: string }) {
  const [row] = await db.insert(tenants).values(values).returning();
  return row;
}

export async function setTenantStatus(id: number, status: "active" | "suspended") {
  const [row] = await db.update(tenants).set({ status }).where(eq(tenants.id, id)).returning();
  return row;
}
