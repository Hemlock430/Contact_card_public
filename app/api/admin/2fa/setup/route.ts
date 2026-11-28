import { NextResponse } from "next/server";
import { apiAuth } from "@/lib/api-auth";
import {
  generateTwoFactorSecret,
  buildOtpAuthUrl,
  generateQrCodeDataUri,
} from "@/lib/2fa";

/**
 * POST /api/admin/2fa/setup
 *
 * Generates a new TOTP secret + QR code. The secret is NOT persisted here —
 * we only persist it after the user successfully verifies a code via
 * /api/admin/2fa/verify. This prevents half-finished setups from breaking
 * login (if they enable 2FA but never confirm the secret, they'd be locked
 * out of their account).
 *
 * Returns:
 *  - { ok: true, qrDataUri, secret, otpAuthUrl } — caller shows the QR + secret
 *  - { ok: false, error } — on auth failure
 */
export async function POST(req: Request) {
  try {
    // (B7): use apiAuth({req}) instead of requireAuth()
    // so checkOrigin(req) runs — every other admin write endpoint does.
    const { user, error } = await apiAuth({ req });
    if (error) return error;
    if (!user) {
      return NextResponse.json(
        { ok: false, error: "Authentication required" },
        { status: 401 }
      );
    }

    // If 2FA is already enabled, refuse — they must disable first.
    if (user.twoFactorEnabled) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "2FA is already enabled. Disable it first to set up a new secret.",
        },
        { status: 400 }
      );
    }

    const secret = generateTwoFactorSecret();
    const otpAuthUrl = buildOtpAuthUrl({
      email: user.email,
      secret,
      issuer: "Contact Card Studio",
    });
    const qrDataUri = await generateQrCodeDataUri(otpAuthUrl);

    // We DON'T store the secret yet — the client must send it back on /verify
    // along with a valid 6-digit code. Only then do we persist.
    //
    // (We could store it as `twoFactorSecret` immediately and just gate login
    // on `twoFactorEnabled`, but doing it this way means a half-finished setup
    // never touches the DB — cleaner + safer.)

    return NextResponse.json({
      ok: true,
      qrDataUri,
      secret,
      otpAuthUrl,
    });
  } catch (err: unknown) {
    if (typeof err === "object" && err !== null && (err as { message?: string }).message === "UNAUTHORIZED") {
      return NextResponse.json(
        { ok: false, error: "Authentication required" },
        { status: 401 }
      );
    }
    console.error("[2fa setup]", err);
    return NextResponse.json(
      { ok: false, error: "Failed to generate 2FA setup" },
      { status: 500 }
    );
  }
}

/**
 * GET /api/admin/2fa/setup
 *
 * Returns whether the current user has 2FA enabled.
 * (Renamed from /status to share the route file — front-end uses this same path.)
 */
export async function GET(req: Request) {
  try {
    // (B7): GET also benefits from Origin check.
    const { user, error } = await apiAuth({ req });
    if (error) return error;
    if (!user) {
      return NextResponse.json(
        { ok: false, error: "Authentication required" },
        { status: 401 }
      );
    }
    return NextResponse.json({
      ok: true,
      enabled: user.twoFactorEnabled,
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Authentication required" },
      { status: 401 }
    );
  }
}
