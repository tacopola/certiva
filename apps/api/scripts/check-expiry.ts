import { pool } from "@certiva/db";
import { runDailyExpiryCheck } from "../src/modules/notifications/notification.service";

async function main() {
  const result = await runDailyExpiryCheck();
  console.log(`Scanned ${result.scanned} records, sent ${result.sent} notifications.`);
  await pool.end();
}

main().catch((err) => {
  console.error("Scan failed:", err);
  process.exit(1);
});
