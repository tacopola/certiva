import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/schema/index.ts",
  out: "./migrations",
  dialect: "postgresql",
  dbCredentials: {
    // The migration role (owns the tables). Only `migrate` connects; `generate` doesn't
    url: process.env.MIGRATION_DATABASE_URL || "postgres://certiva:certiva@localhost:5432/certiva",
  },
});
