import { db } from "@certiva/db";
import { tenantSettings } from "@certiva/db/schema";

const DEFAULTS = { mfaPolicy: "optional" as const };

// The tenant's settings (RLS: only the request's tenant). No row yet = defaults
export async function get() {
  const [row] = await db.select().from(tenantSettings);
  return { mfaPolicy: row?.mfaPolicy ?? DEFAULTS.mfaPolicy };
}

export async function update(values: { mfaPolicy: "optional" | "required" }) {
  const now = new Date();
  await db
    .insert(tenantSettings)
    .values({ ...values, updatedAt: now })
    .onConflictDoUpdate({ target: tenantSettings.tenantId, set: { ...values, updatedAt: now } });
  return get();
}
