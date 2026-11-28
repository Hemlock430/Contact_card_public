/**
 * Safe classification of database errors for server-side diagnostics.
 *
 * Only the error CLASS and Prisma error CODE are ever logged — never the
 * message (Prisma messages can embed host names / connection details), the
 * connection string, passwords, tokens or cookies.
 */

export type DbErrorInfo = {
  /** True when the error is a database availability/schema problem. */
  isDbError: boolean;
  /** Short, safe label describing what went wrong. */
  type: string;
  /** Prisma error code (e.g. P1001), if any. */
  code?: string;
};

const CONNECTION_CODES = new Set(["P1000", "P1001", "P1002", "P1003", "P1008", "P1011", "P1017", "P2024"]);
const SCHEMA_CODES = new Set(["P2021", "P2022"]);

export function classifyDbError(err: unknown): DbErrorInfo {
  const e = (err ?? {}) as { name?: string; code?: string };
  const name = typeof e.name === "string" ? e.name : "UnknownError";
  const code = typeof e.code === "string" ? e.code : undefined;

  if (name === "PrismaClientInitializationError") {
    if (code === "P1000") return { isDbError: true, type: "db_authentication_failed", code };
    if (code === "P1003") return { isDbError: true, type: "db_not_found", code };
    return { isDbError: true, type: "db_connection_failed", code };
  }
  if (code && CONNECTION_CODES.has(code)) return { isDbError: true, type: "db_connection_failed", code };
  if (code && SCHEMA_CODES.has(code)) return { isDbError: true, type: "db_schema_missing_run_migrations", code };
  if (name === "PrismaClientRustPanicError") return { isDbError: true, type: "db_engine_panic", code };
  if (name.startsWith("PrismaClient")) return { isDbError: true, type: `db_${name}`, code };
  return { isDbError: false, type: name, code };
}

let loggedHealthy = false;

/** Logs (once per process) that a DB query succeeded. Safe: no details. */
export function logDbHealthyOnce(context: string): void {
  if (loggedHealthy) return;
  loggedHealthy = true;
  console.info(`[db] connection OK (first successful query in ${context})`);
}
