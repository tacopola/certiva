import "dotenv/config";
import { z } from "zod";

const aes256Key = (name: string) =>
  z
    .string({ error: `${name} must be set` })
    .refine((v) => Buffer.from(v, "base64").length === 32, `${name} must be 32 bytes, base64`);

// Check all env vars at startup so a bad config fails right away
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),

  DATABASE_URL: z.string().min(1, "DATABASE_URL must be set"),
  // The admin host's role (read by @certiva/db when first used)
  PLATFORM_DATABASE_URL: z.string().min(1, "PLATFORM_DATABASE_URL must be set"),

  // 32 random bytes, base64 (openssl rand -base64 32). Separate keys, never derived from each other
  MFA_ENCRYPTION_KEY: aes256Key("MFA_ENCRYPTION_KEY"),
  PII_ENCRYPTION_KEY: aes256Key("PII_ENCRYPTION_KEY"),
  // Cookies are secure unless set to "false" (local http)
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v !== "false"),

  // Tenants live at <subdomain>.<BASE_DOMAIN>
  BASE_DOMAIN: z.string().default("certiva.localhost"),
  // Links in emails; {subdomain} is replaced with the tenant's
  TENANT_URL: z.string().includes("{subdomain}").default("http://{subdomain}.certiva.localhost:5173"),
  UPLOADS_DIR: z.string().default("./uploads"),

  RESEND_API_KEY: z.string().optional(),
  SMTP_FROM: z.string().optional(),

  EXPIRY_CHECK_CRON: z.string().default("0 8 * * *"),
  EXPIRY_CHECK_TZ: z.string().default("Asia/Singapore"),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const problems = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
  throw new Error(`Invalid environment configuration:\n${problems}`);
}

if (parsed.data.MFA_ENCRYPTION_KEY === parsed.data.PII_ENCRYPTION_KEY) {
  throw new Error("Invalid environment configuration:\n  MFA_ENCRYPTION_KEY and PII_ENCRYPTION_KEY must differ");
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === "production";
