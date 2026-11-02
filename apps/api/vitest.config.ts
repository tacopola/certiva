import { defineConfig } from "vitest/config";

// Fixed, test-only keys (32 bytes each)
const testKey = (fill: number) => Buffer.alloc(32, fill).toString("base64");

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "tests/**/*.test.ts"],
    environment: "node",
    // Every email lands in tests/outbox.ts; any other network call fails the test
    setupFiles: ["./tests/setup.ts"],
    // Server code checks env vars when it loads
    env: {
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "postgres://unused:unused@localhost:1/unused",
      PLATFORM_DATABASE_URL: process.env.TEST_PLATFORM_DATABASE_URL ?? "postgres://unused:unused@localhost:1/unused",
      MFA_ENCRYPTION_KEY: testKey(1),
      PII_ENCRYPTION_KEY: testKey(2),
      UPLOADS_DIR: "./uploads-test",
      COOKIE_SECURE: "false",
      // The outbox stands in for Resend; the reminder scan just needs a key set
      RESEND_API_KEY: "test-key",
    },
    fileParallelism: false,
  },
});
