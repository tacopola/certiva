import "dotenv/config";
import path from "node:path";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { connect } from "../src/client";

// Runs as the migration role (owns the tables), never as the app's role
const url = process.env.MIGRATION_DATABASE_URL;
if (!url) throw new Error("MIGRATION_DATABASE_URL must be set");

async function main() {
  const { db, pool } = connect(url!);
  console.log("Running migrations...");
  await migrate(db, {
    migrationsFolder: path.resolve(import.meta.dirname, "../migrations"),
  });
  console.log("Migrations complete.");
  await pool.end();
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
