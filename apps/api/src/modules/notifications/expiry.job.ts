import cron from "node-cron";
import { env } from "../../config/env";
import { runDailyExpiryCheck } from "./notification.service";

export function startExpiryCron() {
  const schedule = env.EXPIRY_CHECK_CRON;
  const timezone = env.EXPIRY_CHECK_TZ;

  cron.schedule(
    schedule,
    async () => {
      console.log(`[expiry-cron] Running scan at ${new Date().toISOString()}`);
      try {
        const result = await runDailyExpiryCheck();
        console.log(
          `[expiry-cron] Scanned ${result.scanned} records, sent ${result.sent} notifications.`
        );
      } catch (err) {
        console.error("[expiry-cron] Failed:", err);
      }
    },
    { timezone }
  );

  console.log(`[expiry-cron] Scheduled with cron expression "${schedule}" (${timezone})`);
}
