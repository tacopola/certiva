import { pool } from "@certiva/db";
import * as userRepository from "../src/modules/users/user.repository";

async function main() {
  const [email] = process.argv.slice(2);
  if (!email) {
    console.error("Usage: npm run reset-2fa -- email@example.com");
    process.exit(1);
  }
  const user = await userRepository.findByEmail(email);
  if (!user) {
    console.error(`No account with email ${email}.`);
    process.exit(1);
  }
  await userRepository.update(user.id, { totpSecret: null, totpEnabled: false });
  console.log(`Two-factor sign-in reset for ${email}. They set it up again at next sign-in.`);
  await pool.end();
}

main().catch((err) => {
  console.error("reset-2fa failed:", err);
  process.exit(1);
});
