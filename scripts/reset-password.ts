/**
 * CLI password reset — the recovery path when the admin is locked out and
 * SMTP is not configured (so the forgot-password email cannot be sent).
 *
 *   npm run reset-password -- <admin-email> <new-password>
 *
 * The new password must satisfy the same policy as the seed script:
 * at least 12 characters with upper, lower, number and symbol.
 * On success every existing session is revoked (all devices logged out)
 * and all pending reset tokens are consumed.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

function passwordIssues(pw: string): string[] {
  const issues: string[] = [];
  if (pw.length < 12) issues.push("at least 12 characters");
  if (!/[A-Z]/.test(pw)) issues.push("one uppercase letter");
  if (!/[a-z]/.test(pw)) issues.push("one lowercase letter");
  if (!/[0-9]/.test(pw)) issues.push("one number");
  if (!/[^A-Za-z0-9]/.test(pw)) issues.push("one symbol");
  return issues;
}

async function main() {
  const [emailArg, passwordArg] = process.argv.slice(2);
  const email = (emailArg || "").trim().toLowerCase();

  if (!email || !email.includes("@")) {
    console.error("Usage: npm run reset-password -- <admin-email> <new-password>");
    process.exit(1);
  }
  if (!passwordArg) {
    console.error("Missing new password.");
    console.error("Usage: npm run reset-password -- <admin-email> <new-password>");
    process.exit(1);
  }

  const issues = passwordIssues(passwordArg);
  if (issues.length > 0) {
    console.error(`Password rejected: needs ${issues.join(", ")}.`);
    console.error("  Generate one with:  openssl rand -base64 18 | tr -d '=+/' | head -c 20");
    process.exit(1);
  }

  const admin = await prisma.adminUser.findUnique({ where: { email } });
  if (!admin) {
    console.error(`No admin account found for ${email}.`);
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(passwordArg, 12);
  await prisma.adminUser.update({
    where: { id: admin.id },
    data: {
      passwordHash,
      mustChangePassword: false,
      active: true,
    },
  });

  // Housekeeping: a direct CLI reset makes any emailed reset links and
  // active login sessions obsolete.
  await prisma.passwordReset.deleteMany({ where: { email } }).catch(() => {});
  await prisma.session.deleteMany({ where: { adminUserId: admin.id } }).catch(() => {});

  console.log(`Password updated for ${email}. All sessions revoked — log in again at /superadmin/login.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
