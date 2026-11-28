/**
 * Build DATABASE_URL from simple, separate settings.
 *
 * Typing a long mysql://user:password@host:3306/db address is error-prone —
 * especially when the password has symbols that must be "URL-encoded". So the
 * app also accepts these plain variables and builds a correct address itself:
 *
 *   MYSQL_HOST      e.g. srv840.hstgr.io
 *   MYSQL_USER      e.g. u123456789_name
 *   MYSQL_PASSWORD  the password exactly as it is (symbols are fine)
 *   MYSQL_DATABASE  e.g. u123456789_cards
 *   MYSQL_PORT      optional, default 3306
 *
 * If MYSQL_HOST, MYSQL_USER, MYSQL_PASSWORD and MYSQL_DATABASE are all set,
 * they win over DATABASE_URL. Otherwise DATABASE_URL is used unchanged.
 * Nothing here is ever logged.
 */

type GlobalWithHost = typeof globalThis & { __ccDbHostOverride?: string };

/** Use this host instead of MYSQL_HOST (set at start-up when the configured host is refused but localhost works). */
export function setDbHostOverride(host: string): void {
  (globalThis as GlobalWithHost).__ccDbHostOverride = host;
  ensureDatabaseUrl();
}

export type DatabaseUrlSource = "MYSQL_* variables" | "DATABASE_URL" | "none";

function clean(value: string | undefined): string {
  // Hosting panels sometimes keep a leading/trailing space or line break.
  return (value ?? "").replace(/^[\s"']+|[\s"']+$/g, "");
}

/** Sets process.env.DATABASE_URL from the MYSQL_* variables when they are all present. */
export function ensureDatabaseUrl(): DatabaseUrlSource {
  const host = (globalThis as GlobalWithHost).__ccDbHostOverride || clean(process.env.MYSQL_HOST);
  const user = clean(process.env.MYSQL_USER);
  // The password is taken as typed — only line breaks at the very ends are removed.
  const password = (process.env.MYSQL_PASSWORD ?? "").replace(/^[\r\n]+|[\r\n]+$/g, "");
  const database = clean(process.env.MYSQL_DATABASE);
  const port = clean(process.env.MYSQL_PORT) || "3306";

  if (host && user && password && database) {
    const enc = encodeURIComponent;
    process.env.DATABASE_URL = `mysql://${enc(user)}:${enc(password)}@${host}:${port}/${enc(database)}?connection_limit=5`;
    return "MYSQL_* variables";
  }
  return process.env.DATABASE_URL ? "DATABASE_URL" : "none";
}
