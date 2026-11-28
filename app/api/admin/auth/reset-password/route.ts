import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hashPassword, revokeUserSessions } from "@/lib/auth";
import { consumeResetTokens, pruneExpiredResetTokens } from "@/lib/password-reset";
import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit-db";
import { getPasswordValidationError } from "@/lib/password-policy";
import { checkOrigin } from "@/lib/csrf";
import { readJsonObject } from "@/lib/api-body";

// 10 attempts per IP per minute — prevents brute-forcing the token.
const MAX_ATTEMPTS = 10;
const WINDOW_MS = 60_000;

/**
 * Two handlers share this file:
 *
 * GET /api/admin/auth/reset-password?token=X
 *   Validates the token WITHOUT consuming it. The reset page calls this to
 *   decide between the "set new password" form and the "invalid link" view.
 *
 * POST /api/admin/auth/reset-password   Body: { token, password }
 *   Atomically claims the token (single-use, race-safe), stores the new
 *   bcrypt password hash, consumes all reset rows for the email and revokes
 *   every session (forces re-login on all devices).
 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const token = url.searchParams.get("token") || "";

    if (!token || typeof token !== "string") {
      return NextResponse.json({ ok: true, valid: false });
    }

    await pruneExpiredResetTokens();

    // bcrypt hashes are salted — we can't look up by hash, so compare
    // against all live candidates (typically 0-2 rows, cheap).
    const candidates = await db.passwordReset.findMany({
      where: { expiresAt: { gt: new Date() }, usedAt: null },
    });

    let valid = false;
    for (const row of candidates) {
      try {
        const bcrypt = await import("bcryptjs");
        if (await bcrypt.compare(token, row.tokenHash)) {
          valid = true;
          break;
        }
      } catch {}
    }

    return NextResponse.json({ ok: true, valid });
  } catch (err) {
    console.error("[reset-password GET]", err);
    return NextResponse.json(
      { ok: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const originError = checkOrigin(req);
  if (originError) return originError;

  try {
    const ip = getClientIp(req);
    const rl = await checkRateLimit(ip, "reset-password", MAX_ATTEMPTS, WINDOW_MS);
    if (!rl.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many attempts. Please wait a minute and try again." },
        { status: 429 }
      );
    }

    const body = await readJsonObject(req);
    const token = body?.token;
    // Validated by the password policy below (which reports non-strings).
    const password = body?.password as string;

    if (!token || typeof token !== "string") {
      return NextResponse.json({ ok: false, error: "Invalid reset link." }, { status: 400 });
    }
    const pwError = getPasswordValidationError(password, "Password");
    if (pwError) {
      return NextResponse.json(
        { ok: false, error: pwError, field: "password", errors: [{ name: "password", message: pwError }] },
        { status: 422 }
      );
    }

    await pruneExpiredResetTokens();

    const candidates = await db.passwordReset.findMany({
      where: { expiresAt: { gt: new Date() }, usedAt: null },
    });

    let matchedRow: { id: string; email: string } | null = null;
    for (const row of candidates) {
      const bcrypt = await import("bcryptjs");
      try {
        if (await bcrypt.compare(token, row.tokenHash)) {
          matchedRow = row;
          break;
        }
      } catch {}
    }

    const GENERIC_BAD_TOKEN =
      "This reset link is invalid, expired, or has already been used. Please request a new one.";

    if (!matchedRow) {
      return NextResponse.json({ ok: false, error: GENERIC_BAD_TOKEN }, { status: 400 });
    }

    // ── Atomic single-use claim (TOCTOU-safe) ─────────────────────────
    // Two concurrent requests with the same valid token must not both
    // reset. The conditional updateMany requires usedAt IS NULL and the
    // token still unexpired; only count=1 wins, count=0 means another
    // request consumed it in the race window.
    const now = new Date();
    const claim = await db.passwordReset.updateMany({
      where: { id: matchedRow.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });

    if (claim.count === 0) {
      return NextResponse.json({ ok: false, error: GENERIC_BAD_TOKEN }, { status: 400 });
    }

    const matchedEmail = matchedRow.email;

    const admin = await db.adminUser.findUnique({
      where: { email: matchedEmail },
    });
    if (!admin) {
      return NextResponse.json({ ok: false, error: "Account unavailable." }, { status: 400 });
    }
    // NOTE: `admin.active` is intentionally not required here — this flow
    // IS the lockout recovery path, so a successful reset re-activates.

    const newHash = await hashPassword(password);
    await db.adminUser.update({
      where: { id: admin.id },
      data: {
        passwordHash: newHash,
        // A legit reset means the forced-change flag is satisfied.
        mustChangePassword: false,
        // Recovery path: prove control of the email + set a new password →
        // the account is trusted again.
        active: true,
      },
    });

    // Single-use policy: consume every other pending reset for this email.
    await consumeResetTokens(matchedEmail);

    // Revoke all sessions — forces re-login on every device.
    await revokeUserSessions(admin.id);

    return NextResponse.json({
      ok: true,
      message: "Password reset successful. Please log in with your new password.",
    });
  } catch (err) {
    console.error("[reset-password POST]", err);
    return NextResponse.json(
      { ok: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
