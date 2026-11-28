import mysql from "mysql2/promise";

/**
 * Hosting panels often give two ways to reach the same MySQL server: a public
 * host name (e.g. srvNNN.hstgr.io) and "localhost". An app running on the same
 * server is usually only allowed in through "localhost" — the public name
 * looks like an outside connection and the login is refused even though the
 * user and password are right.
 *
 * At start-up (production, MYSQL_* settings) this checks the configured host
 * with a plain MySQL login. If that host is refused or unreachable but
 * "localhost" (or 127.0.0.1) works with the SAME user and password, it returns
 * that host so the app can use it. Returns null when nothing needs changing.
 * Never logs or returns credentials.
 */
async function canLogin(host: string, port: number, user: string, password: string, database: string): Promise<boolean> {
  let conn: mysql.Connection | undefined;
  try {
    conn = await mysql.createConnection({ host, port, user, password, database, connectTimeout: 8000 });
    await conn.query("SELECT 1");
    return true;
  } catch {
    return false;
  } finally {
    try {
      await conn?.end();
    } catch {
      /* ignore */
    }
  }
}

export async function chooseWorkingHost(): Promise<string | null> {
  const host = (process.env.MYSQL_HOST ?? "").replace(/^[\s"']+|[\s"']+$/g, "");
  const user = (process.env.MYSQL_USER ?? "").replace(/^[\s"']+|[\s"']+$/g, "");
  const password = (process.env.MYSQL_PASSWORD ?? "").replace(/^[\r\n]+|[\r\n]+$/g, "");
  const database = (process.env.MYSQL_DATABASE ?? "").replace(/^[\s"']+|[\s"']+$/g, "");
  const port = Number((process.env.MYSQL_PORT ?? "").trim() || 3306);
  if (!host || !user || !password || !database) return null;

  if (await canLogin(host, port, user, password, database)) return null; // configured host works
  for (const alt of ["localhost", "127.0.0.1"]) {
    if (alt === host) continue;
    if (await canLogin(alt, port, user, password, database)) return alt;
  }
  return null;
}
