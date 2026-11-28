/**
 * CLI: change the admin login email.
 *
 *   npm run set-admin-email -- <new-email>
 *
 * Updates the admin account's email in place — the password stays the same.
 * Sessions stay valid too (they are bound to the admin id, not the email).
 *
 * Single-admin system: if several accounts ever exist, the OLDEST one is
 * treated as the primary admin and gets renamed.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function main() {
  const emailArg = process.argv.slice(2)[0];
  const email = (emailArg || "").trim().toLowerCase();

  if (!email || !EMAIL_RE.test(email)) {
    console.error(`Usage: npm run set-admin-email -- <new-admin-email>`);
    console.error(`  Rejected "${emailArg || ""}" — not a valid email address.`);
    process.exit(1);
  }

  const admins = await prisma.adminUser.findMany({ orderBy: { createdAt: "asc" } });
  if (admins.length === 0) {
    console.error("No admin account found — run `npm run seed` first.");
    process.exit(1);
  }

  if (admins.some((a) => a.email === email)) {
    console.error(`Nothing to do: an admin already uses ${email}.`);
    process.exit(1);
  }

  const admin = admins[0];
  await prisma.adminUser.update({ where: { id: admin.id }, data: { email } });

  console.log(`Admin login email updated: ${admin.email} → ${email}`);
  console.log("The password is unchanged and existing sessions stay signed in.");
}

main()
  .catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
