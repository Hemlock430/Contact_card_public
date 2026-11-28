/**
 * DB schema sync helper.
 *
 * SCHEMA SYNC STRATEGY:
 *   The database schema is synced at server startup via the `predev` and
 *   `prebuild` scripts in package.json (`npx prisma db push`). This runs
 *   ONCE before the server starts accepting requests — never during a
 *   request.
 *
 *   Previously this module ran `npx prisma db push --accept-data-loss`
 *   inside HTTP request handlers. That was dangerous: a single public
 *   GET to /api/cv/download could trigger a destructive schema migration.
 *   It has been removed.
 *
 *   If the DB schema is out of sync (P2022 "column does not exist"), the
 *   query fails and the API returns a 500 with a clear message telling
 *   the admin to run `npm run setup` or `npx prisma db push` manually.
 *
 * `withDbMigration` is kept as a no-op wrapper so existing call sites
 * don't need to change — it simply executes the query and surfaces any
 * error to the caller.
 */

type MigrationState = {
  ran: boolean;
  ok: boolean;
  error?: string;
};

const globalForMigration = globalThis as unknown as {
  __dbMigrationState?: MigrationState;
};

// Mark as "already ran" so callers that check the state see ok=true.
// The actual schema sync happens at startup, not here.
if (!globalForMigration.__dbMigrationState) {
  globalForMigration.__dbMigrationState = { ran: true, ok: true };
}

/**
 * No-op — schema sync happens at server startup, not during requests.
 * Returns ok=true so callers that check the result proceed normally.
 */
export async function ensureDbSchema(_force = false): Promise<{ ok: boolean; error?: string }> {
  return { ok: true };
}

/**
 * Detects whether a Prisma error is the "column does not exist" error
 * (P2022) OR the "Unknown argument" error (PrismaClientValidationError)
 * that indicates a schema-DB mismatch OR a stale Prisma Client. Used by
 * API routes to return a helpful error message telling the admin to run
 * the setup script.
 *
 * Added detection for `PrismaClientValidationError` ("Unknown
 * argument `fieldName`"). This happens when:
 *   1. The schema.prisma file has a new field (added in   )
 *   2. But `npx prisma generate` hasn't been run yet, so the Prisma
 *      Client TypeScript types don't know about the field
 *   3. The API route tries to use the field name → Prisma Client rejects
 *      it with "Unknown argument `fieldName`. Available options are
 *      marked with ?."
 *
 * The fix is to run `npm run fix-schema` (which runs `prisma db push` +
 * `prisma generate`) and then restart the dev server.
 */
export function isPrismaColumnMissingError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: string; message?: string; name?: string };
  // P2022 = "column does not exist" (DB schema out of sync)
  if (e.code === "P2022") return true;
  if (typeof e.message === "string" && /does not exist in the current database/i.test(e.message)) return true;
  // PrismaClientValidationError = "Unknown argument `fieldName`" (Prisma Client types out of sync)
  if (e.name === "PrismaClientValidationError") return true;
  if (typeof e.message === "string" && /Unknown argument/i.test(e.message)) return true;
  return false;
}

/**
 * Executes the given DB query function. If it fails with P2022 (column
 * missing), the error is re-thrown so the caller can surface a helpful
 * message. No auto-migration is attempted — schema sync is a startup-time
 * operation only.
 */
export async function withDbMigration<T>(fn: () => Promise<T>): Promise<T> {
  return fn();
}
