/**
 * Runs once when the Next.js server starts.
 *
 * On a production server with a MySQL DATABASE_URL it creates the database
 * tables and the first admin login automatically (see lib/auto-setup.ts), so
 * hosting without a terminal needs no manual `npm run db:deploy` / `seed`.
 * It never blocks start-up and never runs during `next build` or local dev.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  if (process.env.NODE_ENV !== "production") return;
  if (process.env.AUTO_DB_SETUP === "false") return;

  const { ensureDatabaseUrl } = await import("./lib/db-env");
  ensureDatabaseUrl(); // builds DATABASE_URL from MYSQL_* variables when they are set
  const url = process.env.DATABASE_URL || "";
  const { setSetupStatus } = await import("./lib/auto-setup");
  if (!url.startsWith("mysql://")) {
    setSetupStatus({ phase: "skipped", hint: "DATABASE_URL is missing or does not start with mysql://" });
    console.warn("[setup] DATABASE_URL is missing or is not a mysql:// address — database setup skipped");
    return;
  }
  if (/DB_USER|DB_PASSWORD|DB_NAME|DB_HOST|DATABASE_USER_HERE|DATABASE_HOST_HERE/.test(url)) {
    setSetupStatus({ phase: "skipped", hint: "DATABASE_URL still contains placeholder words" });
    console.warn(
      "[setup] DATABASE_URL still contains placeholder words (DB_USER / DB_PASSWORD / DB_NAME) — put your real MySQL details in it"
    );
    return;
  }

  const { runDatabaseSetup } = await import("./lib/auto-setup");
  void runDatabaseSetup();
}
