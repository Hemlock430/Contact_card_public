import { NextResponse } from "next/server";
import { createSession } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  verifyTwoFactorToken,
  consumeBackupCode,
  verifyTwoFactorTempToken,
} from "@/lib/2fa";
// (issue #7c): Migrated from the in-memory rate limiter to the
// persistent DB-backed one.
//
// 2FA attempts live in their OWN bucket ("login-2fa"). They used to share
// the "login" bucket with the password check — and /login clears that bucket
// on every correct password. So an attacker who knows the password could
// submit 4 wrong codes, log in again (counter reset), submit 4 more, and so
// on: the 6-digit code could be brute-forced without ever hitting the limit.
// The password route never touches this bucket.
import { checkRateLimit, resetRateLimit } from "@/lib/rate-limit-db";
import { getClientIp } from "@/lib/client-ip";
import { checkOrigin } from "@/lib/csrf";
import { readJsonObject, INVALID_JSON_BODY } from "@/lib/api-body";

const RATE_LIMIT_ACTION = "login-2fa";
const VERIFY_2FA_RATE_LIMIT_MAX_ATTEMPTS = 5;
const VERIFY_2FA_RATE_LIMIT_WINDOW_MS = 60_000; // 1 minute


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

/**
 * POST /api/admin/auth/verify-2fa
 *
 * Body: { tempToken: string, token: string }
 *   - tempToken: the short-lived token returned by /login when 2FA is enabled
 *   - token:     the 6-digit code from the authenticator app, OR an 8-4-4-4 backup code
 *
 * On success: creates the real session cookie (logs the user in).
 * On failure: returns an error, the temp token remains valid until its 5-min TTL
 *             expires (so the user can retry without re-typing the password).
 */
export async function POST(req: Request) {
  try {
    // CSRF: this endpoint creates a session, so it gets the same Origin /
    // Referer check as every other non-GET endpoint (it was the only state
    // changing auth route without it).
    const csrfError = checkOrigin(req);
    if (csrfError) return csrfError;

    const ip = getClientIp(req);

    // checkRateLimit atomically increments on every call. Call it ONCE here
    // to count this attempt; failure paths just return their status.
    const rl = await checkRateLimit(
      ip,
      RATE_LIMIT_ACTION,
      VERIFY_2FA_RATE_LIMIT_MAX_ATTEMPTS,
      VERIFY_2FA_RATE_LIMIT_WINDOW_MS
    );
    if (!rl.allowed) {
      return tooManyAttempts(
        Math.ceil((rl.retryAfterMs ?? VERIFY_2FA_RATE_LIMIT_WINDOW_MS) / 1000)
      );
    }

    // A malformed / non-JSON body is a client error (400), not a crash.
    const body = await readJsonObject(req);
    if (!body) {
      return NextResponse.json(INVALID_JSON_BODY, { status: 400 });
    }
    const { tempToken, token } = body;

    if (!tempToken || typeof tempToken !== "string") {
      return NextResponse.json(
        { ok: false, error: "Missing session token. Please log in again." },
        { status: 400 }
      );
    }
    if (!token || typeof token !== "string") {
      return NextResponse.json(
        { ok: false, error: "Please enter your 6-digit code." },
        { status: 400 }
      );
    }

    const tempCheck = verifyTwoFactorTempToken(tempToken);
    if (!tempCheck.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: tempCheck.expired
            ? "Your login session expired. Please log in again."
            : "Invalid session. Please log in again.",
        },
        { status: 401 }
      );
    }

    const user = await db.adminUser.findUnique({
      where: { id: tempCheck.adminUserId! },
    });
    if (!user || !user.active) {
      return NextResponse.json(
        { ok: false, error: "Account unavailable. Please contact support." },
        { status: 401 }
      );
    }

    // Defensive: if 2FA was disabled between the login call and this call
    // (e.g. via another tab), just complete the login.
    if (!user.twoFactorEnabled || !user.twoFactorSecret) {
      const userAgent = req.headers.get("user-agent") || "Unknown";
      await createSession(user.id, userAgent, req);
      await resetRateLimit(ip, RATE_LIMIT_ACTION);
      return NextResponse.json({
        ok: true,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          profileImage: user.profileImage || null,
        },
      });
    }

    // Try TOTP (6 digits) first.
    const cleanToken = token.trim();
    let codeValid = false;

    if (/^\d{6}$/.test(cleanToken)) {
      codeValid = verifyTwoFactorToken(cleanToken, user.twoFactorSecret);
    }

    // Fall back to backup codes. consumeBackupCode() verifies AND removes the
    // used hash atomically (compare-and-swap on the stored list), so the same
    // one-time code can never be accepted twice — see lib/2fa.ts.
    if (!codeValid) {
      codeValid = (await consumeBackupCode(user.id, cleanToken)).ok;
    }

    if (!codeValid) {
      // Attempt was already counted by the preflight checkRateLimit call.
      return NextResponse.json(
        {
          ok: false,
          error:
            "Invalid code. Try the 6-digit code from your app, or a backup code.",
        },
        { status: 401 }
      );
    }

    // Success — clear the 2FA rate-limiter and create the real session.
    await resetRateLimit(ip, RATE_LIMIT_ACTION);
    const userAgent = req.headers.get("user-agent") || "Unknown";
    await createSession(user.id, userAgent, req);

    return NextResponse.json({
      ok: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        profileImage: user.profileImage || null,
      },
    });
  } catch (err) {
    console.error("[verify-2fa]", err);
    return NextResponse.json(
      { ok: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
