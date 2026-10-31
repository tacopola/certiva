import { pool, withTenant } from "@certiva/db";
import * as tenantRepository from "../src/modules/tenants/tenant.repository";
import * as authRepository from "../src/modules/auth/auth.repository";
import * as userRepository from "../src/modules/users/user.repository";

async function main() {
  // pnpm passes a literal "--" through
  const [subdomain, email] = process.argv.slice(2).filter((a) => a !== "--");
  if (!subdomain || !email) {
    console.error("Usage: pnpm --filter @certiva/api reset-2fa -- <tenant> email@example.com");
    process.exit(1);
  }
  const tenant = await tenantRepository.findBySubdomain(subdomain);
  if (!tenant) {
    console.error(`No tenant with subdomain "${subdomain}".`);
    process.exit(1);
  }
  const done = await withTenant(tenant.id, async () => {
    const user = await userRepository.findByEmail(email);
    if (!user) return false;
    await userRepository.update(user.id, { totpSecret: null, totpEnabled: false, mfaLastStep: null });
    await authRepository.replaceRecoveryCodes(user.id, []);
    await authRepository.deleteUserSessions(user.id);
    return true;
  });
  if (!done) {
    console.error(`No account with email ${email} in ${subdomain}.`);
    process.exit(1);
  }
  console.log(`Two-factor sign-in reset for ${email}. They set it up again at next sign-in.`);
  await pool.end();
}

main().catch((err) => {
  console.error("reset-2fa failed:", err);
  process.exit(1);
});
