import { pool, withTenant } from "@certiva/db";
import { roleSchema } from "../src/modules/users/user.schema";
import { hashPassword } from "../src/modules/users/user.service";
import * as tenantRepository from "../src/modules/tenants/tenant.repository";
import * as userRepository from "../src/modules/users/user.repository";

async function main() {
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
  if (password.length < 8) {
    console.error("Password must be at least 8 characters.");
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
