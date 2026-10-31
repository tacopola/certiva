import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // src/index.ts connects as the app role (certiva_app) when it loads
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://unused:unused@localhost:1/unused",
    },
    fileParallelism: false,
  },
});
