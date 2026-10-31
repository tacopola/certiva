import cron from "node-cron";
import { platformDb, sql, withTenant } from "@certiva/db";
import { env } from "../../config/env";
import * as tenantRepository from "../tenants/tenant.repository";
import { runDailyExpiryCheck } from "./notification.service";

// Identifies this job's advisory lock (any constant)
const LOCK_KEY = 4210001;

// Every active tenant, each in its own RLS-scoped transaction, so a tenant's
// reminders only use its own records and go to its own users. The lock means
// one run at a time even with several API processes
export async function runExpiryCheckForAllTenants() {
  return platformDb.transaction(async (tx) => {
    const { rows } = await tx.execute<{ locked: boolean }>(
      sql`select pg_try_advisory_xact_lock(${LOCK_KEY}) as locked`
    );
    if (!rows[0]?.locked) return { ran: false, scanned: 0, sent: 0 };

    let scanned = 0;
    let sent = 0;
    for (const tenant of await tenantRepository.listActive()) {
      try {
        const result = await withTenant(tenant.id, () => runDailyExpiryCheck(tenant));
        scanned += result.scanned;
        sent += result.sent;
      } catch (err) {
        // One tenant's failure shouldn't stop the others
        console.error(`[expiry-cron] Failed for tenant ${tenant.subdomain}:`, err);
      }
    }
    return { ran: true, scanned, sent };
  });
}

export function startExpiryCron() {
  const schedule = env.EXPIRY_CHECK_CRON;
  const timezone = env.EXPIRY_CHECK_TZ;

  cron.schedule(
    schedule,
    async () => {
      console.log(`[expiry-cron] Running scan at ${new Date().toISOString()}`);
      try {
        const result = await runExpiryCheckForAllTenants();
        console.log(
          result.ran
            ? `[expiry-cron] Scanned ${result.scanned} records, sent ${result.sent} notifications.`
            : "[expiry-cron] Another process is running the scan; skipped."
        );
      } catch (err) {
        console.error("[expiry-cron] Failed:", err);
      }
    },
    { timezone }
  );

  console.log(`[expiry-cron] Scheduled with cron expression "${schedule}" (${timezone})`);
}
