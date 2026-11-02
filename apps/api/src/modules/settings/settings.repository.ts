import { db } from "@certiva/db";
import { tenantSettings } from "@certiva/db/schema";

type Settings = {
  mfaPolicy: "optional" | "required";
  employeeTeamId: number | null;
  companyTeamId: number | null;
};

const DEFAULTS: Settings = { mfaPolicy: "optional", employeeTeamId: null, companyTeamId: null };

// The tenant's settings (RLS: only the request's tenant). No row yet = defaults
export async function get(): Promise<Settings> {
  const [row] = await db.select().from(tenantSettings);
  return row
    ? { mfaPolicy: row.mfaPolicy, employeeTeamId: row.employeeTeamId, companyTeamId: row.companyTeamId }
    : DEFAULTS;
}

export async function update(values: Partial<Settings>) {
  const now = new Date();
  await db
    .insert(tenantSettings)
    .values({ ...values, updatedAt: now })
    .onConflictDoUpdate({ target: tenantSettings.tenantId, set: { ...values, updatedAt: now } });
  return get();
}
