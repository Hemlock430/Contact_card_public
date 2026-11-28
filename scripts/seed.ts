/**
 * Minimal seed: creates the admin account only.
 *
 *   npm run seed
 *
 * Requires DEFAULT_ADMIN_EMAIL + DEFAULT_ADMIN_PASSWORD in .env.
 * The password must be strong (see lib/password-policy.ts) — placeholder
 * values are rejected.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const PLACEHOLDER_PASSWORDS = new Set([
  "REPLACE_WITH_A_STRONG_RANDOM_PASSWORD",
  "V-Chitra@2024",
  "Hemlock@2024",
  "changeme",
  "ChangeMeToAStrongPassword!",
]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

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
  const email = (process.env.DEFAULT_ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.DEFAULT_ADMIN_PASSWORD || "";

  if (!EMAIL_RE.test(email)) {
    console.error("Seed aborted: set DEFAULT_ADMIN_EMAIL in .env to a valid email address.");
    process.exit(1);
  }
  if (!password || PLACEHOLDER_PASSWORDS.has(password)) {
    console.error("Seed aborted: set DEFAULT_ADMIN_PASSWORD in .env to a real, strong password.");
    console.error('  Generate one with:  openssl rand -base64 18 | tr -d "=+/" | head -c 20');
    process.exit(1);
  }
  const issues = passwordIssues(password);
  if (issues.length > 0) {
    console.error(`Seed aborted: DEFAULT_ADMIN_PASSWORD needs ${issues.join(", ")}.`);
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const existing = await prisma.adminUser.findUnique({ where: { email } });
  if (existing) {
    console.log(`Admin ${email} already exists — nothing to do.`);
    return;
  }

  await prisma.adminUser.create({
    data: {
      email,
      name: email.split("@")[0],
      passwordHash,
      role: "SUPER_ADMIN",
      mustChangePassword: false,
    },
  });
  await prisma.siteSettings.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default", siteName: "V-Chitra" },
  });
  console.log(`Seeded admin ${email} — you can now log in at /superadmin/login.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
