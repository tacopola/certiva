import { closePools, withPlatform } from "@certiva/db";
import { hashPassword, newPasswordSchema } from "../src/lib/passwords";
import { audit } from "../src/modules/platform/platform-auth.service";
import * as platformRepository from "../src/modules/platform/platform.repository";

// Operator CLI for service admins (needs PLATFORM_DATABASE_URL). Everything
// else, including tenant users, is managed from the admin app.
//   create <email> "<Full Name>" <password>   first sign-in sets up 2FA
//   reset-2fa <email>                         lost phone: set up again at next sign-in
const USAGE = `Usage:
  pnpm --filter @certiva/api platform-admin -- create admin@example.com "Full Name" 'a-long-password-12+'
  pnpm --filter @certiva/api platform-admin -- reset-2fa admin@example.com`;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

async function main() {
  // pnpm passes a literal "--" through
  const [command, email, name, password] = process.argv.slice(2).filter((a) => a !== "--");
  const cli = { id: 0, email: "cli" };

  if (command === "create" && email && name && password) {
    const strong = newPasswordSchema.safeParse(password);
    if (!strong.success) fail(strong.error.issues[0].message);
    const passwordHash = await hashPassword(password);
    const created = await withPlatform(async () => {
      if (await platformRepository.findAdminByEmail(email)) return null;
      const admin = await platformRepository.createAdmin({ email, name, passwordHash });
      await audit(cli, { action: "platform_admin.create", summary: `Created service admin ${email} (CLI)` });
      return admin;
    });
    if (!created) fail(`A service admin with email ${email} already exists.`);
    console.log(`Created service admin ${email}. Sign in on the admin host to set up two-factor sign-in.`);
  } else if (command === "reset-2fa" && email) {
    const done = await withPlatform(async () => {
      const admin = await platformRepository.findAdminByEmail(email);
      if (!admin) return false;
      await platformRepository.updateAdmin(admin.id, { totpSecret: null, totpEnabled: false, mfaLastStep: null });
      await platformRepository.deleteAdminSessions(admin.id);
      await audit(cli, { action: "platform_admin.reset_2fa", summary: `Reset two-factor sign-in for ${email} (CLI)` });
      return true;
    });
    if (!done) fail(`No service admin with email ${email}.`);
    console.log(`Two-factor sign-in reset for ${email}. They set it up again at next sign-in.`);
  } else {
    fail(USAGE);
  }
  await closePools();
}

main().catch((err) => {
  console.error("platform-admin failed:", err);
  process.exit(1);
});
