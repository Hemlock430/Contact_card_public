import { NextResponse } from "next/server";
import { db, describeDbError } from "@/lib/db";
import { getSetupStatus } from "@/lib/auto-setup";
import { checkDatabaseUrl } from "@/lib/db-url-check";
import { ensureDatabaseUrl } from "@/lib/db-env";
import { runDatabaseProbe } from "@/lib/db-probe";

/**
 * GET /api/health — is the database reachable and set up?
 *
 * Public on purpose so a deployment can be checked without server access.
 * Reveals only coarse facts: whether the connection works, a Prisma error
 * CODE (e.g. P1001) and the start-up setup status. Never the connection
 * string, host, user, password or any data.
 */
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const source = ensureDatabaseUrl();
  const url = process.env.DATABASE_URL || "";
  const urlFormat = !url
    ? "missing"
    : /DB_USER|DB_PASSWORD|DB_NAME|DB_HOST|HERE/.test(url)
      ? "has_placeholder_words"
      : url.startsWith("mysql://")
        ? "mysql"
        : "not_mysql";

  let database: "ok" | "unreachable_or_not_ready" = "ok";
  let code = "";
  let errorType = "";
  try {
    await db.adminUser.count();
  } catch (err) {
    const info = describeDbError(err);
    database = "unreachable_or_not_ready";
    code = info.code;
    errorType = info.name;
  }

  // ?probe=1 — independent login test with a plain MySQL client (see lib/db-probe.ts).
  const probe = new URL(req.url).searchParams.get("probe") === "1" ? await runDatabaseProbe() : undefined;

  return NextResponse.json(
    { ok: database === "ok", ...(probe ? { probe } : {}), database, code, errorType, urlFormat, urlSource: source, urlProblems: checkDatabaseUrl(url), setup: getSetupStatus() },
    { status: database === "ok" ? 200 : 503, headers: { "Cache-Control": "no-store" } }
  );
}
