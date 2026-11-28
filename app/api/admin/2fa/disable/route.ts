import { NextResponse } from "next/server";
import { verifyPassword, revokeUserSessions } from "@/lib/auth";
import { apiAuth } from "@/lib/api-auth";
import { db } from "@/lib/db";
import {
  verifyTwoFactorToken,
  consumeBackupCode,
} from "@/lib/2fa";
import { readJsonObject, INVALID_JSON_BODY } from "@/lib/api-body";

/**
 * POST /api/admin/2fa/disable
 *
 * Body: { password: string, token: string }
 *
 * Disabling 2FA requires both the user's password AND a valid 6-digit code
 * (or 8-digit backup code) from the authenticator app. This prevents a
 * malicious admin who has hijacked a session from disabling 2FA — they'd
 * also need the password + the physical phone.
 *
 * Returns:
 *  - { ok: true } — 2FA disabled, secret + backup codes wiped, all sessions revoked
 *  - { ok: false, error }
 */
export async function POST(req: Request) {
  try {
    // (B7): use apiAuth({req}) so checkOrigin runs.
    const { user, error } = await apiAuth({ req });
    if (error) return error;
    if (!user) {
      return NextResponse.json(
        { ok: false, error: "Authentication required" },
        { status: 401 }
      );
    }

    if (!user.twoFactorEnabled) {
      return NextResponse.json(
        { ok: false, error: "2FA is not enabled." },
        { status: 400 }
      );
    }

    const body = await readJsonObject(req);
    if (!body) {
      return NextResponse.json(INVALID_JSON_BODY, { status: 400 });
    }
    const { password, token } = body;

    if (!password || typeof password !== "string") {
      const msg = "Password is required to disable 2FA.";
      return NextResponse.json(
        { ok: false, error: msg, field: "password", errors: [{ name: "password", message: msg }] },
        { status: 400 }
      );
    }
    if (!token || typeof token !== "string") {
      const msg = "A valid 6-digit code or backup code is required.";
      return NextResponse.json(
        { ok: false, error: msg, field: "token", errors: [{ name: "token", message: msg }] },
        { status: 400 }
      );
    }

    // Step 1: verify the password.
    const passwordValid = await verifyPassword(password, user.passwordHash);
    if (!passwordValid) {
      const msg = "Incorrect password.";
      return NextResponse.json(
        { ok: false, error: msg, field: "password", errors: [{ name: "password", message: msg }] },
        { status: 401 }
      );
    }

    // Step 2: verify the TOTP code OR a backup code.
    //
    // Backup codes are one-time use, so verifying and removing the used hash
    // must be atomic — consumeBackupCode() does both in a compare-and-swap,
    // so two simultaneous requests with the same code cannot both pass.
    // (Same helper as /api/admin/auth/verify-2fa.)
    const cleanToken = token.trim();
    let codeValid = false;

    // Try TOTP first (6 digits).
    if (user.twoFactorSecret && /^\d{6}$/.test(cleanToken)) {
      codeValid = verifyTwoFactorToken(cleanToken, user.twoFactorSecret);
    }

    // Fall back to backup codes (8-4-4-4 format = 19 chars including dashes, or 16 hex digits).
    if (!codeValid) {
      codeValid = (await consumeBackupCode(user.id, cleanToken)).ok;
    }

    if (!codeValid) {
      const msg = "Invalid 2FA code. Try the 6-digit code from your app, or a backup code.";
      return NextResponse.json(
        {
          ok: false,
          error: msg,
          field: "token",
          errors: [{ name: "token", message: msg }],
        },
        { status: 401 }
      );
    }

    // Both checks passed — wipe 2FA + revoke all sessions (forces re-login).
    await db.adminUser.update({
      where: { id: user.id },
      data: {
        twoFactorSecret: null,
        twoFactorEnabled: false,
        twoFactorBackupCodes: null,
      },
    });

    await revokeUserSessions(user.id);

    return NextResponse.json({
      ok: true,
      message: "2FA disabled. Please log in again.",
    });
  } catch (err: unknown) {
    if ((err as { message?: string })?.message === "UNAUTHORIZED") {
      return NextResponse.json(
        { ok: false, error: "Authentication required" },
        { status: 401 }
      );
    }
    console.error("[2fa disable]", err);
    return NextResponse.json(
      { ok: false, error: "Failed to disable 2FA" },
      { status: 500 }
    );
  }
}
