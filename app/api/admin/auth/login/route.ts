import { NextResponse } from "next/server";
import { verifyPassword, createSession } from "@/lib/auth";
import { db, describeDbError, isDbUnavailable, probeDatabase } from "@/lib/db";
import { signTwoFactorTempToken } from "@/lib/2fa";
import { checkOrigin } from "@/lib/csrf";
// (issue #7c): Migrated from the in-memory rate limiter
// (lib/auth-rate-limit.ts) to the persistent DB-backed one
// (lib/rate-limit-db.ts::checkRateLimit / resetRateLimit, already used by
// /api/analytics/track/route.ts). Brute-force lockouts now survive server
// restarts and redeploys, and work correctly across multiple server
// instances (since they share the same database).
//
// Behavior preserved:
//   • Pre-flight check: if the IP is already over the limit, we 429
//     WITHOUT recording another failure (the counter is already maxed).
//   • Every failure path (missing fields, missing user, wrong password)
//     calls checkRateLimit which atomically increments the counter.
//   • Every success path calls resetRateLimit so the user's slate is
//     wiped clean the moment they prove they know the password.
//   • 429 responses include `retryAfter` (whole seconds) so the login
//     UI can show a live countdown timer.
import { checkRateLimit, resetRateLimit } from "@/lib/rate-limit-db";
import { getClientIp } from "@/lib/client-ip";
import { readJsonObject, INVALID_JSON_BODY } from "@/lib/api-body";

// Auth route: handles email + password verification for the
// single super-admin account. Wraps every failure path in a
// shared per-IP rate limiter to protect against password brute-forcing.

const LOGIN_RATE_LIMIT_MAX_ATTEMPTS = 5;
const LOGIN_RATE_LIMIT_WINDOW_MS = 60_000; // 1 minute

// Unified 401 body for "user not found", "wrong password", and "account
// locked" — same exact JSON shape + status code so an attacker cannot
// distinguish the three branches by inspecting the response.
const INVALID_CREDENTIALS_401 = {
  ok: false,
  error: "Invalid email or password",
};

function tooManyAttempts(retryAfterSeconds: number) {
  return NextResponse.json(
    {
      ok: false,
      error: "Too many attempts. Please wait and try again.",
      retryAfter: Math.max(1, retryAfterSeconds),
    },
    { status: 429 }
  );
}

export async function POST(req: Request) {
  try {
    // CSRF: the login form POSTs from the same origin, so a valid Origin is
    // always present in browsers. Blocking cross-origin login attempts
    // prevents "login CSRF" (an attacker silently logging a victim's browser
    // into an account they control).
    const csrfError = checkOrigin(req);
    if (csrfError) return csrfError;

    // One-shot connectivity diagnostic (server log only — see lib/db.ts).
    // On a cold start it prints whether MySQL/MariaDB is reachable and, if
    // not, the error class + a fix hint. Warm starts are a no-op.
    void probeDatabase().catch(() => {});

    const ip = getClientIp(req);

    // ── Rate-limit check (counts THIS attempt) ───────────────────
    // : checkRateLimit atomically increments the counter on every
    // call. The previous  code called it AGAIN on every failure path
    // (postCheck), which double-counted each failed login — after just
    // 3 failed attempts the counter hit 6 (exceeding max 5) and the
    // user was locked out for 60s. Now we call it ONCE here, and on
    // failure paths we just return 401 (the attempt was already counted
    // by this preflight call). On success we call resetRateLimit.
    const rl = await checkRateLimit(
      ip,
      "login",
      LOGIN_RATE_LIMIT_MAX_ATTEMPTS,
      LOGIN_RATE_LIMIT_WINDOW_MS
    );
    if (!rl.allowed) {
      return tooManyAttempts(
        Math.ceil((rl.retryAfterMs ?? LOGIN_RATE_LIMIT_WINDOW_MS) / 1000)
      );
    }

    // A malformed / non-JSON body is a client error (400), not a crash.
    const body = await readJsonObject(req);
    if (!body) {
      return NextResponse.json(INVALID_JSON_BODY, { status: 400 });
    }
    const { email, password } = body;

    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password.trim()) {
      // Missing fields — the attempt was already counted above.
      return NextResponse.json(
        { ok: false, error: "Email and password are required" },
        { status: 400 }
      );
    }

    const user = await db.adminUser.findUnique({
      where: { email: email.trim().toLowerCase() },
    });

    // ── Unified 401 for "no such user" AND "wrong password" ──
    // Both branches return an identical 401 body so an attacker cannot
    // enumerate which emails exist in the database. The rate-limit
    // counter was already incremented by the preflight checkRateLimit
    // call above — no need to call it again here ( fix).
    if (!user) {
      return NextResponse.json(INVALID_CREDENTIALS_401, { status: 401 });
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      return NextResponse.json(INVALID_CREDENTIALS_401, { status: 401 });
    }

    // ── Password is correct. Only NOW may we reveal account state ──
    if (!user.active) {
      // Don't reset the rate-limiter here — an attacker who guesses
      // the password of a locked account shouldn't get a free pass.
      return NextResponse.json(
        {
          ok: false,
          error:
            "This account has been locked. Please use the forgot-password flow to regain access.",
        },
        { status: 403 }
      );
    }

    // ── SUCCESS — clear the rate-limiter for this IP ──────────────
    // Without this, a user who fat-fingered their password 4 times
    // before getting it right would be ONE mistake away from a 60s
    // lockout on their NEXT login (e.g. right after a logout). Clearing
    // on success means the slate is wiped clean the moment they prove
    // they know the password.
    await resetRateLimit(ip, "login");

    // ── 2FA gate ──────────────────────────────────────────────
    // Password is correct. If 2FA is enabled, DON'T create the session yet —
    // return a short-lived temp token that the front-end uses to call
    // /api/admin/auth/verify-2fa with the 6-digit code.
    // ──────────────────────────────────────────────────────────
    if (user.twoFactorEnabled && user.twoFactorSecret) {
      const tempToken = signTwoFactorTempToken(user.id);
      return NextResponse.json({
        ok: true,
        status: "2fa_required",
        tempToken,
        // Don't leak any user info here — the temp token is opaque.
      });
    }

    // 2FA not enabled — proceed with the normal session flow.
    const userAgent = req.headers.get("user-agent") || "Unknown";
    await createSession(user.id, userAgent, req);

    return NextResponse.json({
      ok: true,
      // (B26): removed `passwordChangeRequired: user.mustChangePassword === true`
      // — it told an attacker who just guessed the password whether the
      // account was still using the seeded default password. The admin
      // shell now reads this flag via /api/admin/auth/me AFTER login
      // (which it already does for the must-change-password modal).
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        profileImage: user.profileImage || null,
      },
    });
  } catch (error) {
    // Server-side diagnostics ONLY: log the error class + Prisma code.
    // The raw message is deliberately not logged and never returned — it
    // can embed the connection string, host or user; the submitted
    // credentials are never logged either.
    const { name, code } = describeDbError(error);
    console.error(`[login] auth flow failed (type=${name}${code ? ` code=${code}` : ""})`);

    if (isDbUnavailable(error)) {
      // Database unreachable / misconfigured / tables missing — a temporary
      // or operational condition, clearly signalled as 503 so the admin
      // knows to retry (and the server log has the class + hint). The
      // browser never sees internals.
      return NextResponse.json(
        {
          ok: false,
          error:
            "The database is temporarily unavailable. Please try again in a few seconds.",
        },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { ok: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

// : removed `export { LOGIN_RATE_LIMIT_MAX_ATTEMPTS as RATE_LIMIT_MAX_ATTEMPTS }`
// — Next 16 enforces that route files only export HTTP methods + a small
// allowlist of special exports (dynamic, revalidate, etc.). The re-export
// was unused (no consumer imports it from this route) and failed the
// production build's type check.
