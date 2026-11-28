import { spawn } from "child_process";
import path from "path";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";

/**
 * First-start database setup for hosting where there is no terminal.
 *
 * When the production server starts (see /instrumentation.ts) this:
 *   1. creates / updates the MySQL tables  (prisma migrate deploy — only
 *      applies migrations that are missing, never drops data), and
 *   2. creates the first admin login from DEFAULT_ADMIN_EMAIL +
 *      DEFAULT_ADMIN_PASSWORD — ONLY if there is no admin yet.
 *
 * It never blocks or crashes the site: every problem is logged as one short
 * "[setup] …" line (error CODE only — never passwords or connection strings)
 * and the server keeps running. Turn it off with AUTO_DB_SETUP=false.
 */

let started = false;

const LOG = "[setup]";

const HINTS: Record<string, string> = {
  P1000: "the database user or password in DATABASE_URL is wrong",
  P1001: "cannot reach the database server — check the host and port in DATABASE_URL",
  P1002: "the database server timed out",
  P1003: "the database name in DATABASE_URL does not exist",
  P1017: "the database server closed the connection",
  P3005: "the database already has tables that were not created by migrations",
  timeout: "setting up the tables took too long",
  spawn_failed: "could not start the Prisma tool (is the 'prisma' package installed?)",
};

function runMigrations(): Promise<{ ok: boolean; code?: string }> {
  return new Promise((resolve) => {
    const cli = path.join(process.cwd(), "node_modules", "prisma", "build", "index.js");
    let child;
    try {
      child = spawn(process.execPath, [cli, "migrate", "deploy"], {
        cwd: process.cwd(),
        env: process.env,
        stdio: ["ignore", "pipe", "pipe"],
      });
    } catch {
      resolve({ ok: false, code: "spawn_failed" });
      return;
    }
    let out = "";
    const grab = (b: Buffer) => {
      out += b.toString();
      if (out.length > 20000) out = out.slice(-20000);
    };
    child.stdout?.on("data", grab);
    child.stderr?.on("data", grab);
    const timer = setTimeout(() => {
      child.kill();
      resolve({ ok: false, code: "timeout" });
    }, 120_000);
    child.on("error", () => {
      clearTimeout(timer);
      resolve({ ok: false, code: "spawn_failed" });
    });
    child.on("close", (exit) => {
      clearTimeout(timer);
      const m = out.match(/\bP\d{4}\b/);
      resolve({ ok: exit === 0, code: m?.[0] });
    });
  });
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function strongEnough(pw: string): boolean {
  return pw.length >= 12 && /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /[0-9]/.test(pw) && /[^A-Za-z0-9]/.test(pw);
}

async function ensureFirstAdmin(): Promise<void> {
  if ((await db.adminUser.count()) > 0) {
    console.info(`${LOG} admin account already exists — nothing to create`);
    return;
  }
  const email = (process.env.DEFAULT_ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.DEFAULT_ADMIN_PASSWORD || "";
  if (!EMAIL_RE.test(email)) {
    console.warn(`${LOG} no admin yet — set DEFAULT_ADMIN_EMAIL to a valid email and redeploy to create it`);
    return;
  }
  if (!strongEnough(password) || /REPLACE|CHOOSE|PLACEHOLDER/i.test(password)) {
    console.warn(
      `${LOG} no admin yet — set DEFAULT_ADMIN_PASSWORD (12+ characters with upper, lower, number and symbol) and redeploy`
    );
    return;
  }
  const passwordHash = await bcrypt.hash(password, 12);
  await db.adminUser.create({
    data: {
      email,
      name: email.split("@")[0],
      passwordHash,
      role: "SUPER_ADMIN",
      mustChangePassword: false,
    },
  });
  await db.siteSettings.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default", siteName: "V-Chitra" },
  });
  console.info(`${LOG} created the first admin account (${email}) — you can sign in now`);
}

export async function runDatabaseSetup(): Promise<void> {
  if (started) return;
  started = true;
  try {
    console.info(`${LOG} checking the database tables…`);
    const result = await runMigrations();
    if (!result.ok) {
      const hint = (result.code && HINTS[result.code]) || "see the Prisma error code above";
      console.error(`${LOG} could not set up the tables (${result.code || "unknown error"}): ${hint}`);
      return;
    }
    console.info(`${LOG} tables are ready`);
    await ensureFirstAdmin();
  } catch (err) {
    const name = err && typeof err === "object" && "name" in err ? String((err as { name?: unknown }).name) : "Error";
    console.error(`${LOG} setup stopped (${name}) — the site keeps running`);
  }
}
