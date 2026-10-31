import { pool, withTenant } from "@certiva/db";
import { roleSchema } from "../src/modules/users/user.schema";
import { hashPassword, newPasswordSchema } from "../src/lib/passwords";
import * as tenantRepository from "../src/modules/tenants/tenant.repository";
import * as userRepository from "../src/modules/users/user.repository";

async function main() {
  // Bootstraps an account with a password, for the platform operator (e.g. a tenant's
// first IT account). Everyone else is invited from the app. Phase 5 replaces this.
// pnpm passes a literal "--" through
  const [roleArg, subdomain, name, email, password] = process.argv.slice(2).filter((a) => a !== "--");
  const role = roleSchema.safeParse(roleArg);
  if (!role.success || !subdomain || !name || !email || !password) {
    console.error(
      "Usage: pnpm --filter @certiva/api create-it -- <tenant> \"Full Name\" email@example.com 'StrongPassword123!'"
    );
    console.error(
      "   or: pnpm --filter @certiva/api create-admin -- <tenant> \"Full Name\" email@example.com 'StrongPassword123!'"
    );
    process.exit(1);
  }
  const strong = newPasswordSchema.safeParse(password);
  if (!strong.success) {
    console.error(strong.error.issues[0].message);
    process.exit(1);
  }
  const tenant = await tenantRepository.findBySubdomain(subdomain);
  if (!tenant) {
    console.error(`No tenant with subdomain "${subdomain}".`);
    process.exit(1);
  }

  const created = await withTenant(tenant.id, async () => {
    if (await userRepository.emailTaken(email)) return null;
    return userRepository.create({
      name,
      email,
      role: role.data,
      passwordHash: await hashPassword(password),
    });
  });
  if (!created) {
    console.error(`A user with email ${email} already exists in ${subdomain} — nothing created.`);
    process.exit(1);
  }

  console.log(`Created ${created.role} user ${created.email} in ${subdomain} (id ${created.id}).`);
  await pool.end();
}

main().catch((err) => {
  console.error("create-user failed:", err);
  process.exit(1);
});
