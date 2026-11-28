import { NextResponse } from "next/server";
import { apiAuth } from "@/lib/api-auth";
import { db } from "@/lib/db";
import {
  verifyTwoFactorToken,
  generateBackupCodes,
} from "@/lib/2fa";
import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit-db";
import { readJsonObject, INVALID_JSON_BODY } from "@/lib/api-body";

// (B10): migrated from in-memory Map to DB-backed
// checkRateLimit so the limit survives server restarts + works across
// instances. Same params (5 / 60s) as before.
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 60_000;


/**
 * POST /api/admin/2fa/verify
 *
 * Body: { secret: string, token: string }
 *
 * Called after /api/admin/2fa/setup returned the secret / QR code (2FA is
 * driven through these API routes only — there is no settings page) and the
 * user typed in the 6-digit code from their authenticator app. We verify the
 * code against the secret they were shown, and if it matches, we:
 *   1. Persist the secret to the DB
 *   2. Flip `twoFactorEnabled = true`
 *   3. Generate 10 one-time backup codes (return the PLAIN codes for the user
 *      to save — we only store the bcrypt hashes)
 *
 * Returns:
 *  - { ok: true, backupCodes: string[] } — caller shows these once + offers download
 *  - { ok: false, error } — invalid code, rate-limited, etc.
 */
export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    // : DB-backed rate limit (replaces the in-memory Map).
    const rl = await checkRateLimit(ip, "2fa-verify-admin", MAX_ATTEMPTS, WINDOW_MS);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: "Too many attempts. Please wait a minute and try again.",
        },
        { status: 429, headers: rl.retryAfterMs ? { "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)) } : {} }
      );
    }

    // (B7): use apiAuth({req}) so checkOrigin runs.
    const { user, error } = await apiAuth({ req });
    if (error) return error;
    if (!user) {
      return NextResponse.json(
        { ok: false, error: "Authentication required" },
        { status: 401 }
      );
    }

    if (user.twoFactorEnabled) {
      return NextResponse.json(
        { ok: false, error: "2FA is already enabled." },
        { status: 400 }
      );
    }

    const body = await readJsonObject(req);
    if (!body) {
      return NextResponse.json(INVALID_JSON_BODY, { status: 400 });
    }
    const { secret, token } = body;

    if (!secret || typeof secret !== "string") {
      return NextResponse.json(
        { ok: false, error: "Missing secret." },
        { status: 400 }
      );
    }
    if (!token || typeof token !== "string") {
      return NextResponse.json(
        { ok: false, error: "Please enter the 6-digit code." },
        { status: 400 }
      );
    }

    if (!verifyTwoFactorToken(token, secret)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Invalid code. Make sure your device's time is correct and try again.",
        },
        { status: 400 }
      );
    }

    // Code is valid — persist the secret + generate backup codes.
    const { plain, hashes } = await generateBackupCodes();

    await db.adminUser.update({
      where: { id: user.id },
      data: {
        twoFactorSecret: secret,
        twoFactorEnabled: true,
        twoFactorBackupCodes: JSON.stringify(hashes),
      },
    });

    // Revoke other sessions as a security precaution — forces re-login with
    // 2FA on every device. The current session (the one setting up 2FA) is
    // preserved so they don't get booted out mid-setup.
    // NOTE: apiAuth returns the user but not the session row — fetch the
    // current session from the cookie to exclude it from revocation.
    const { getSession } = await import("@/lib/auth");
    const currentSession = await getSession();
    if (currentSession) {
      await db.session.deleteMany({
        where: {
          adminUserId: user.id,
          NOT: { id: currentSession.id },
        },
      });
    }

    return NextResponse.json({
      ok: true,
      backupCodes: plain,
      message:
        "2FA enabled. Save your backup codes — you'll need them if you lose your phone.",
    });
  } catch (err: unknown) {
    if (typeof err === "object" && err !== null && (err as { message?: string }).message === "UNAUTHORIZED") {
      return NextResponse.json(
        { ok: false, error: "Authentication required" },
        { status: 401 }
      );
    }
    console.error("[2fa verify]", err);
    return NextResponse.json(
      { ok: false, error: "Failed to verify 2FA code" },
      { status: 500 }
    );
  }
}
