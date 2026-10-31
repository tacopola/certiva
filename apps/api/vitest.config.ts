import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    environment: "node",
    // Server code checks env vars when it loads
    env: {
      JWT_SECRET: "test-secret",
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://unused:unused@localhost:1/unused",
      UPLOADS_DIR: "./uploads-test",
      COOKIE_SECURE: "false",
      // Reminder tests mock fetch, the scan just needs a key set
      RESEND_API_KEY: "test-key",
    },
    fileParallelism: false,
  },
});
