import mysql from "mysql2/promise";

/**
 * Independent database login test (does NOT use Prisma).
 *
 * Used by /api/health?probe=1 to tell apart "Prisma / app problem" from
 * "wrong credentials / host not allowed". It tries the saved settings with a
 * plain MySQL client and, if that fails, the same user on localhost and
 * 127.0.0.1. Results contain only coarse codes — never the user, password,
 * host, database name or the server's own error text.
 */

export type ProbeAttempt = {
  label: string;
  result: "login_ok" | "failed";
  /** MySQL / network error code, e.g. ER_ACCESS_DENIED_ERROR, ECONNREFUSED. */
  code?: string;
  errno?: number;
  /** What the server said it saw as the client: "localhost", "an IP address", "a host name", or "unknown". */
  serverSawClientAs?: string;
  /** Number of tables found (login_ok only). */
  tables?: number;
  ms: number;
};

export type ProbeReport = {
  settingsLookFine: boolean;
  passwordShape: {
    hasLeadingOrTrailingSpace: boolean;
    startsOrEndsWithQuote: boolean;
    hasBackslash: boolean;
  };
  attempts: ProbeAttempt[];
  verdict: string;
};

type Creds = { host: string; port: number; user: string; password: string; database: string };

function readCreds(): Creds | null {
  try {
    const u = new URL(process.env.DATABASE_URL || "");
    if (u.protocol !== "mysql:") return null;
    return {
      host: u.hostname,
      port: Number(u.port || 3306),
      user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password),
      database: decodeURIComponent(u.pathname.replace(/^\//, "").split("?")[0]),
    };
  } catch {
    return null;
  }
}

function clientKind(message: string): string {
  const m = message.match(/@'([^']*)'/);
  if (!m) return "unknown";
  const host = m[1];
  if (/^localhost$/i.test(host)) return "localhost";
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":")) return "an IP address";
  return "a host name";
}

async function tryLogin(label: string, c: Creds): Promise<ProbeAttempt> {
  const started = Date.now();
  let conn: mysql.Connection | undefined;
  try {
    conn = await mysql.createConnection({
      host: c.host,
      port: c.port,
      user: c.user,
      password: c.password,
      database: c.database,
      connectTimeout: 8000,
    });
    const [rows] = await conn.query("SHOW TABLES");
    return { label, result: "login_ok", tables: Array.isArray(rows) ? rows.length : 0, ms: Date.now() - started };
  } catch (err) {
    const e = err as { code?: string; errno?: number; message?: string };
    return {
      label,
      result: "failed",
      code: e.code,
      errno: e.errno,
      serverSawClientAs: e.message ? clientKind(e.message) : undefined,
      ms: Date.now() - started,
    };
  } finally {
    try {
      await conn?.end();
    } catch {
      /* ignore */
    }
  }
}

function verdictFor(attempts: ProbeAttempt[]): string {
  const ok = attempts.find((a) => a.result === "login_ok");
  const first = attempts[0];
  if (first?.result === "login_ok") {
    return "The saved settings LOG IN fine with a plain MySQL client. The problem is therefore inside the app/Prisma, not the credentials.";
  }
  if (ok) {
    return `The saved settings are rejected, but the same user and password WORK when connecting via "${ok.label}". Use that host in MYSQL_HOST.`;
  }
  const code = first?.code;
  if (code === "ER_ACCESS_DENIED_ERROR") {
    return "MySQL says ACCESS DENIED for every host tried: the password is wrong for this user, OR this user is not allowed to connect from the app server. Reset the user's password in Hostinger and re-save MYSQL_PASSWORD.";
  }
  if (code === "ER_DBACCESS_DENIED_ERROR") {
    return "The user logs in but has NO permission on this database. In Hostinger, assign the user to the database with full access.";
  }
  if (code === "ER_BAD_DB_ERROR") {
    return "The user logs in but the database name does not exist. Check MYSQL_DATABASE.";
  }
  if (code === "ECONNREFUSED" || code === "ETIMEDOUT" || code === "ENOTFOUND" || code === "EHOSTUNREACH") {
    return `The database server cannot be reached (${code}). Check MYSQL_HOST and that MySQL is enabled.`;
  }
  return `The test failed with ${code || "an unknown error"}.`;
}

export async function runDatabaseProbe(): Promise<ProbeReport> {
  const c = readCreds();
  if (!c) {
    return {
      settingsLookFine: false,
      passwordShape: { hasLeadingOrTrailingSpace: false, startsOrEndsWithQuote: false, hasBackslash: false },
      attempts: [],
      verdict: "No usable mysql:// settings were found, so no login test was possible.",
    };
  }
  const pw = c.password;
  const cleaned = pw.replace(/^[\s"']+|[\s"']+$/g, "");

  const jobs: Promise<ProbeAttempt>[] = [tryLogin("saved host", c)];
  if (cleaned !== pw) jobs.push(tryLogin("saved host, password trimmed of spaces/quotes", { ...c, password: cleaned }));
  if (!/^(localhost)$/i.test(c.host)) jobs.push(tryLogin("localhost", { ...c, host: "localhost" }));
  if (c.host !== "127.0.0.1") jobs.push(tryLogin("127.0.0.1", { ...c, host: "127.0.0.1" }));
  const attempts = await Promise.all(jobs);

  return {
    settingsLookFine: true,
    passwordShape: {
      hasLeadingOrTrailingSpace: pw !== pw.trim(),
      startsOrEndsWithQuote: /^["']|["']$/.test(pw),
      hasBackslash: pw.includes("\\"),
    },
    attempts,
    verdict: verdictFor(attempts),
  };
}
