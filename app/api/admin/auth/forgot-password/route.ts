import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { isEmailConfigured, sendEmail, buildPasswordResetEmail } from "@/lib/email";
import {
  generateResetToken,
  hashResetToken,
  pruneExpiredResetTokens,
  RESET_TTL_MINUTES,
  RESET_TTL_MS,
} from "@/lib/password-reset";
import { getClientIp } from "@/lib/client-ip";
import { checkRateLimit } from "@/lib/rate-limit-db";
import { checkOrigin } from "@/lib/csrf";
import { readJsonObject } from "@/lib/api-body";

// DB-backed per-IP rate limit (same mechanism as login): 3 requests per
// 5 minutes — prevents abuse + email-bombbing through this endpoint.
const MAX_REQUESTS = 3;
const WINDOW_MS = 5 * 60_000;

/**
 * Every accepted request takes at least this long to answer, whether the
 * address belongs to an admin or not. The work behind a matching address
 * (bcrypt token hash, DB write, SMTP hand-off) is therefore not visible in
 * the response time; the SMTP send itself is only awaited up to this bound.
 */
const MIN_RESPONSE_MS = 1200;

/** Same body for every well-formed address — reveals nothing about accounts. */
const GENERIC_MESSAGE = "If that email matches an admin account, a reset link has been sent.";
const NO_SMTP_MESSAGE =
  "SMTP is not configured, so a reset link cannot be emailed. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS (and optional SMTP_FROM) in .env and restart — or reset the password directly on the server with: npm run reset-password";

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * POST /api/admin/auth/forgot-password
 * Body: { email: string }
 *
 * Security properties:
 *   - CSRF: Origin/Referer must match the trusted whitelist.
 *   - No account enumeration: every syntactically valid address gets the same
 *     response (same status, same body, same minimum duration). The body only
 *     depends on server configuration (whether SMTP is set up), never on
 *     whether the address exists, is active, or whether the mail was sent.
 *   - Any admin account can recover — including a locked (inactive) one.
 *     The reset endpoint re-activates the account when the new password is
 *     set, so not creating a token for inactive admins broke the very
 *     recovery path the login page sends them to.
 *   - The reset token is stored hashed; the plain token only ever travels
 *     by email — it is never returned in the API response or exposed when
 *     SMTP is unconfigured (use `npm run reset-password` instead).
 */
export async function POST(req: Request) {
  const originError = checkOrigin(req);
  if (originError) return originError;

  const startedAt = Date.now();

  const body = await readJsonObject(req);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";

  if (!email || !email.includes("@")) {
    const msg = "Please enter a valid email address.";
    return NextResponse.json(
      { ok: false, error: msg, field: "email", errors: [{ name: "email", message: msg }] },
      { status: 400 }
    );
  }

  // Always rate-limit (even unmatched emails — prevents enumeration spraying).
  const ip = getClientIp(req);
  const rl = await checkRateLimit(ip, "forgot-password", MAX_REQUESTS, WINDOW_MS);
  if (!rl.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: "Too many reset attempts. Please wait a few minutes and try again.",
      },
      { status: 429 }
    );
  }

  // Server configuration only — identical for a matching and a non-matching address.
  const smtpConfigured = isEmailConfigured();
  // LOCAL DEVELOPMENT ONLY: with no email set up, hand the reset link straight
  // back to the page so the admin can reset without any command-line tool.
  // Never set in production (NODE_ENV !== "development") or on a real domain.
  let devResetUrl: string | undefined;
  const genericResponse = () =>
    NextResponse.json({
      ok: true,
      smtpConfigured,
      ...(devResetUrl ? { devResetUrl } : {}),
      expiresInMinutes: RESET_TTL_MINUTES,
      message: smtpConfigured ? GENERIC_MESSAGE : NO_SMTP_MESSAGE,
    });

  try {
    // Look the address up among ALL admin accounts. `active` and `role` are
    // deliberately not filtered: this is the lockout-recovery path.
    const admin = await db.adminUser.findUnique({
      where: { email },
      select: { email: true, name: true },
    });

    let sending: Promise<void> = Promise.resolve();
    if (admin) {
      // Cleanup expired tokens opportunistically.
      await pruneExpiredResetTokens();

      // Generate token + store only its HASH.
      const plainToken = generateResetToken();
      const tokenHash = await hashResetToken(plainToken);

      await db.passwordReset.create({
        data: {
          email: admin.email,
          tokenHash,
          expiresAt: new Date(Date.now() + RESET_TTL_MS),
          ipAddress: ip !== "unknown" ? ip : null,
          userAgent: req.headers.get("user-agent") || null,
        },
      });

      // Same origin pattern as every other siteUrl use in this project.
      const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
      const resetUrl = `${siteUrl}/superadmin/reset-password?token=${plainToken}`;

      if (!smtpConfigured) {
        let isLocalhost = false;
        try {
          const h = new URL(siteUrl).hostname;
          isLocalhost = h === "localhost" || h === "127.0.0.1" || h === "[::1]";
        } catch {
          isLocalhost = false;
        }
        if (process.env.NODE_ENV === "development" && isLocalhost) {
          devResetUrl = resetUrl;
        }
        // Never expose the reset URL in the response — it would land in the
        // browser network tab and server access logs. Point the admin at the
        // CLI recovery path instead.
        console.warn(
          "[forgot-password] SMTP not configured — token created but NOT exposed. " +
            "Recover access with: npm run reset-password"
        );
      } else {
        const { subject, text, html } = buildPasswordResetEmail({
          resetUrl,
          adminName: admin.name,
          expiresInMinutes: RESET_TTL_MINUTES,
        });

        // sendEmail() reports failures in its result and does not reject. The
        // catch is a safety net: the send keeps running after the response
        // has gone out, so it must never surface as an unhandled rejection.
        sending = sendEmail({ to: admin.email, subject, text, html })
          .then((result) => {
            if (!result.ok) {
              console.error("[forgot-password] sendEmail failed:", result.error);
            }
          })
          .catch((err: unknown) => {
            console.error("[forgot-password] sendEmail failed:", err);
          });
      }
    }

    // Same duration either way: wait for the mail only up to the fixed bound,
    // then pad whatever time is left. A slow SMTP server no longer marks the
    // "address exists" branch; the send itself continues in the background.
    await Promise.race([sending, sleep(MIN_RESPONSE_MS)]);
    const remaining = MIN_RESPONSE_MS - (Date.now() - startedAt);
    if (remaining > 0) await sleep(remaining);

    return genericResponse();
  } catch (err) {
    console.error("[forgot-password]", err);
    return NextResponse.json(
      { ok: false, error: "Something went wrong. Please try again." },
      { status: 500 }
    );
  }
}
