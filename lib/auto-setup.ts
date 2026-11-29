import { spawn } from "child_process";
import { readdirSync, readFileSync } from "fs";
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

/** What the start-up setup did, readable from /api/health (safe: codes and short hints only). */
export type SetupStatus = {
  phase: string;
  code?: string;
  hint?: string;
  /** Exit code of the table-setup tool (null = it was killed). */
  exit?: number | null;
  /** Last part of the tool's output with every credential removed. */
  detail?: string;
};

/** Removes anything that could be a credential from tool output before it is shown. */
function redact(text: string): string {
  let out = text.replace(/[a-z]+:\/\/\S+/gi, "[url]");
  try {
    const u = new URL(process.env.DATABASE_URL || "");
    const secrets = [
      u.username,
      u.password,
      decodeURIComponent(u.username),
      decodeURIComponent(u.password),
      u.hostname,
      u.pathname.replace(/^\//, ""),
    ];
    for (const sec of secrets) {
      if (sec && sec.length >= 3) out = out.split(sec).join("[hidden]");
    }
  } catch {
    /* DATABASE_URL could not be parsed — the URL pattern above already removed it */
  }
  return out
    .replace(/\u001b\[[0-9;]*m/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(-320);
}

type GlobalWithSetup = typeof globalThis & { __ccSetupStatus?: SetupStatus };

export function setSetupStatus(status: SetupStatus): void {
  (globalThis as GlobalWithSetup).__ccSetupStatus = status;
}

export function getSetupStatus(): SetupStatus {
  return (globalThis as GlobalWithSetup).__ccSetupStatus ?? { phase: "not_run" };
}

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

function runMigrations(): Promise<{ ok: boolean; code?: string; exit?: number | null; detail?: string }> {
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
      resolve({ ok: exit === 0, code: m?.[0], exit, detail: exit === 0 ? undefined : redact(out) });
    });
  });
}

const CONNECTION_CODES = new Set(["P1000", "P1001", "P1002", "P1003", "P1017", "timeout"]);

/**
 * Backup way to create the tables: run the saved migration SQL through the
 * database connection the app already has. Safe to repeat — every table is
 * created with IF NOT EXISTS and "already exists" errors are ignored.
 */
async function createTablesDirectly(): Promise<{ ok: boolean; note: string }> {
  try {
    const root = path.join(process.cwd(), "prisma", "migrations");
    const folders = readdirSync(root, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
    let ran = 0;
    for (const folder of folders) {
      const file = path.join(root, folder, "migration.sql");
      let sql = "";
      try {
        sql = readFileSync(file, "utf8");
      } catch {
        continue;
      }
      const statements = sql
        .split(/;\s*\n/)
        .map((chunk) =>
          chunk
            .split("\n")
            .filter((line) => !line.trim().startsWith("--"))
            .join("\n")
            .trim()
            .replace(/;$/, "")
        )
        .filter(Boolean);
      for (const original of statements) {
        const statement = original.replace(/^CREATE TABLE\s+(?!IF NOT EXISTS)/i, "CREATE TABLE IF NOT EXISTS ");
        try {
          await db.$executeRawUnsafe(statement);
          ran++;
        } catch (err) {
          const msg = err instanceof Error ? err.message : "";
          // "Duplicate column name" (1060): an ALTER TABLE ... ADD COLUMN from a migration that was already applied.
          if (!/already exists|Duplicate (key|foreign key|constraint|column)|errno: 121|1826|1061|1060/i.test(msg)) {
            return { ok: false, note: `direct SQL failed: ${redact(msg).slice(-160)}` };
          }
        }
      }
    }
    await db.adminUser.count(); // the tables must now exist
    return { ok: true, note: `direct SQL ok (${ran} statements)` };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "unknown";
    return { ok: false, note: `direct SQL error: ${redact(msg).slice(-160)}` };
  }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function strongEnough(pw: string): boolean {
  return pw.length >= 12 && /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /[0-9]/.test(pw) && /[^A-Za-z0-9]/.test(pw);
}

async function ensureFirstAdmin(): Promise<void> {
  if ((await db.adminUser.count()) > 0) {
    console.info(`${LOG} admin account already exists — nothing to create`);
    setSetupStatus({ phase: "admin_exists" });
    return;
  }
  const email = (process.env.DEFAULT_ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.DEFAULT_ADMIN_PASSWORD || "";
  if (!EMAIL_RE.test(email)) {
    console.warn(`${LOG} no admin yet — set DEFAULT_ADMIN_EMAIL to a valid email and redeploy to create it`);
    setSetupStatus({ phase: "no_admin", hint: "DEFAULT_ADMIN_EMAIL is missing or not a valid email" });
    return;
  }
  if (!strongEnough(password) || /REPLACE|CHOOSE|PLACEHOLDER/i.test(password)) {
    console.warn(
      `${LOG} no admin yet — set DEFAULT_ADMIN_PASSWORD (12+ characters with upper, lower, number and symbol) and redeploy`
    );
    setSetupStatus({ phase: "no_admin", hint: "DEFAULT_ADMIN_PASSWORD is too weak or missing (needs 12+ characters, upper, lower, number, symbol)" });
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
  setSetupStatus({ phase: "admin_created" });
}

export async function runDatabaseSetup(): Promise<void> {
  if (started) return;
  started = true;
  try {
    console.info(`${LOG} checking the database tables…`);
    setSetupStatus({ phase: "running" });
    const result = await runMigrations();
    let how = "tables are ready";
    if (!result.ok) {
      const connectionProblem = !!result.code && CONNECTION_CODES.has(result.code);
      // Backup: if the Prisma tool itself could not run (not a connection problem),
      // create the tables straight from the saved migration SQL.
      const direct = connectionProblem ? { ok: false, note: "" } : await createTablesDirectly();
      if (!direct.ok) {
        const hint = (result.code && HINTS[result.code]) || "see 'detail' for the tool output";
        console.error(`${LOG} could not set up the tables (${result.code || "unknown error"}): ${hint}`);
        setSetupStatus({
          phase: "tables_failed",
          code: result.code,
          hint,
          exit: result.exit,
          detail: [result.detail, direct.note].filter(Boolean).join(" | ").slice(-420),
        });
        return;
      }
      how = "tables are ready (created directly)";
    }
    console.info(`${LOG} ${how}`);
    setSetupStatus({ phase: "tables_ready", hint: how });
    await ensureFirstAdmin();
  } catch (err) {
    const name = err && typeof err === "object" && "name" in err ? String((err as { name?: unknown }).name) : "Error";
    console.error(`${LOG} setup stopped (${name}) — the site keeps running`);
    setSetupStatus({ phase: "error", code: name });
  }
}
