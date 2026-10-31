import { pool } from "@certiva/db";
import { runExpiryCheckForAllTenants } from "../src/modules/notifications/expiry.job";

async function main() {
  const result = await runExpiryCheckForAllTenants();
  console.log(
    result.ran
      ? `Scanned ${result.scanned} records, sent ${result.sent} notifications.`
      : "Another process is running the scan; nothing done."
  );
  await pool.end();
}

main().catch((err) => {
  console.error("Scan failed:", err);
  process.exit(1);
});
