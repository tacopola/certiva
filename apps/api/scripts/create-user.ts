import { pool } from "@certiva/db";
import { roleSchema } from "../src/modules/users/user.schema";
import { hashPassword } from "../src/modules/users/user.service";
import * as userRepository from "../src/modules/users/user.repository";

async function main() {
  const [roleArg, name, email, password] = process.argv.slice(2);
  const role = roleSchema.safeParse(roleArg);
  if (!role.success || !name || !email || !password) {
    console.error(
      "Usage: npm run create-it -- \"Full Name\" email@example.com 'StrongPassword123!'"
    );
    console.error(
      "   or: npm run create-admin -- \"Full Name\" email@example.com 'StrongPassword123!'"
    );
    process.exit(1);
  }
  if (password.length < 8) {
    console.error("Password must be at least 8 characters.");
    process.exit(1);
  }

  if (await userRepository.emailTaken(email)) {
    console.error(`A user with email ${email} already exists — nothing created.`);
    process.exit(1);
  }

  const created = await userRepository.create({
    name,
    email,
    role: role.data,
    passwordHash: await hashPassword(password),
  });

  console.log(`Created ${created.role} user ${created.email} (id ${created.id}).`);
  await pool.end();
}

main().catch((err) => {
  console.error("create-user failed:", err);
  process.exit(1);
});
