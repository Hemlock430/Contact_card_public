import { PrismaClient } from '@prisma/client'
import { ensureDatabaseUrl } from './db-env'

// Build DATABASE_URL from MYSQL_HOST/USER/PASSWORD/DATABASE when those are set.
ensureDatabaseUrl()

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  })

// One process-wide singleton: Next.js may reload modules between requests
// (dev mode / serverless), but the connection pool must survive so we don't
// open a new MySQL pool per request on Hostinger.
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db

// Gracefully disconnect on shutdown so we don't leak open connections.
for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sig, async () => {
    try {
      await db.$disconnect();
    } catch {
      // ignore — we're shutting down anyway
    }
    process.exit(0);
  });
}

/**
 * Classify a database error WITHOUT exposing secrets.
 *
 * Returns only the error class name and Prisma error code — safe for server
 * logs. The raw message is deliberately NOT returned: Prisma / driver
 * messages can embed the connection string, host, user or SQL text, and
 * that must never reach the browser or even a log line.
 *
 *   P1001  can't reach the database server (wrong host / port / firewall)
 *   P1010  access denied (bad user or password)
 *   P1003  database does not exist
 *   P2021  the table does not exist (migration not applied)
 *   P2024  connection pool timed out
 */
export function describeDbError(err: unknown): { name: string; code: string } {
  if (err && typeof err === "object") {
    const withCode = err as { name?: string; code?: string };
    return {
      name: withCode.name ?? "UnknownError",
      code: typeof withCode.code === "string" ? withCode.code : "",
    };
  }
  return { name: String(err), code: "" };
}

/**
 * True when the error means "the database itself is not usable":
 * unreachable server, denied credentials, missing database or table.
 * Used by API routes to answer 503 (temporary, retry-worthy) instead of
 * a generic 500, while still never leaking any internals.
 */
export function isDbUnavailable(err: unknown): boolean {
  const { name, code } = describeDbError(err);
  return (
    ["P1001", "P1010", "P1003", "P2021", "P2024"].includes(code) ||
    /PrismaClientInitializer|PrismaClientInitialization/i.test(name)
  );
}

/**
 * One-shot connectivity probe with server-only diagnostic logging.
 *
 * Logs a single line describing WHETHER the connection succeeded and the
 * ERROR CLASS if it failed. Never logs the DATABASE_URL, credentials,
 * tokens or query text. Intended to be called at first DB use (e.g. from
 * the login route) — cheap enough to run on every cold start.
 */
let probed = false;
export async function probeDatabase(): Promise<{ ok: boolean; code?: string }> {
  if (probed) return { ok: true };
  probed = true;
  try {
    await db.$queryRaw`SELECT 1`; // dialect-neutral
    console.log("[db] MySQL/MariaDB connection OK");
    return { ok: true };
  } catch (err) {
    const { name, code } = describeDbError(err);
    console.error(`[db] connection FAILED (type=${name} code=${code})`);
    // The top-level Prisma error often wraps the driver failure, so the
    // specific code may be empty — classify by name as well.
    const unreachable = code === "P1001" || /PrismaClientInitialization/i.test(name);
    console.error(
      unreachable
        ? "[db] hint: can't reach the server — check DATABASE_URL host/port and that the Hostinger MySQL service is enabled"
        : code === "P1010"
          ? "[db] hint: access denied — check the MySQL user and password in DATABASE_URL"
          : code === "P2021"
            ? "[db] hint: tables missing — run scripts/migrate-mysql.sql (or npx prisma db push)"
            : "[db] check DATABASE_URL in .env (format: mysql://USER:PASSWORD@HOST:3306/DBNAME)"
    );
    return { ok: false, code };
  }
}
