import "dotenv/config";
import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { connect } from "../src/client";
import { runDataSteps } from "../src/data-steps";

// Runs as the migration role (owns the tables), never as the app's role
const url = process.env.MIGRATION_DATABASE_URL;
if (!url) throw new Error("MIGRATION_DATABASE_URL must be set");

async function main() {
  const { db, pool } = connect(url!);
  console.log("Running migrations...");
  await migrate(db, {
    migrationsFolder: path.resolve(import.meta.dirname, "../migrations"),
  });
  const steps = await runDataSteps(db, process.env);
  if (steps.nricEncrypted) console.log(`Encrypted ${steps.nricEncrypted} NRIC/FIN values.`);
  if (steps.totpReencrypted) console.log(`Re-encrypted ${steps.totpReencrypted} TOTP secrets.`);
  console.log("Migrations complete.");
  await pool.end();
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
