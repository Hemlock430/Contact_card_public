import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiAuth } from "@/lib/api-auth";
import {
  destroySession,
  verifyPassword,
  revokeUserSessions,
} from "@/lib/auth";

/**
 * POST /api/admin/auth/lockout
 * Body: { password: string }
 *
 * What this does:
 *   1. Verifies the caller's current password (so a hijacked session can't
 *      lock the account without knowing the password).
 *   2. Sets `AdminUser.active = false` — this immediately blocks ALL future
 *      logins (login API already rejects inactive users; middleware also
 *      rejects sessions whose user is inactive).
 *   3. Revokes ALL sessions for the user (including the current one) —
 *      forces immediate logout on every device.
 *   4. Destroys the caller's session cookie.
 *
 * Recovery:
 *   The only way to unlock the account is to use the forgot-password flow.
 *   When a password reset succeeds, the reset-password route automatically
 *   re-activates the account (we wire that up there too).
 *
 * Returns:
 *   - 200 { ok: true } on success
 *   - 401 if password is wrong
 *   - 400 if password missing
 *   - 500 on internal error
 */
export async function POST(req: Request) {
  try {
    // (B7): use apiAuth({req}) so checkOrigin runs.
    // The lockout endpoint is especially sensitive — a successful CSRF
    // attack here instantly locks the admin out.
    const { user, error } = await apiAuth({ req });
    if (error) return error;
    if (!user) {
      return NextResponse.json(
        { ok: false, error: "Not authenticated." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const password = body?.password;
    if (!password || typeof password !== "string") {
      return NextResponse.json(
        { ok: false, error: "Please enter your current password to confirm." },
        { status: 400 }
      );
    }

    // Re-fetch the user to get the latest passwordHash (the user returned
    // by apiAuth might be stale if the password was just changed elsewhere).
    const admin = await db.adminUser.findUnique({
      where: { id: user.id },
    });
    if (!admin) {
      return NextResponse.json(
        { ok: false, error: "Account not found." },
        { status: 404 }
      );
    }

    const valid = await verifyPassword(password, admin.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { ok: false, error: "Incorrect password. Please try again." },
        { status: 401 }
      );
    }

    // ── Lock the account ─────────────────────────────────────────────
    await db.adminUser.update({
      where: { id: admin.id },
      data: { active: false },
    });

    // Revoke ALL sessions for this user (including the current one).
    await revokeUserSessions(admin.id);

    // Destroy the caller's session cookie.
    await destroySession();

    return NextResponse.json({
      ok: true,
      message:
        "Account locked. All sessions have been revoked. Use the forgot-password flow to regain access.",
    });
  } catch (err) {
    console.error("[lockout]", err);
    return NextResponse.json(
      { ok: false, error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}
