/**
 * Email helper — sends transactional email via SMTP (password-reset links).
 *
 * Setup (optional — only needed for the emailed forgot-password flow):
 *   SMTP_HOST=smtp.gmail.com
 *   SMTP_PORT=587
 *   SMTP_USER=you@gmail.com
 *   SMTP_PASS=<16-char Gmail App Password — NOT your normal password>
 *   SMTP_FROM=you@gmail.com        (defaults to SMTP_USER)
 *
 * With Gmail: enable 2-Step Verification, then create an App Password at
 * myaccount.google.com → Security → App passwords ("Mail"). Free tier is
 * ~500 emails/day — far more than a password-reset flow ever needs.
 *
 * If SMTP is NOT configured, forgot-password still creates a token but the
 * admin recovers access with the CLI:  npm run reset-password
 */
import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";

type SmtpConfig = {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
};

function getSmtpConfig(): SmtpConfig | null {
  const host = process.env.SMTP_HOST;
  const portStr = process.env.SMTP_PORT;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || user;

  if (!host || !portStr || !user || !pass || !from) {
    return null;
  }

  const port = parseInt(portStr, 10);
  if (Number.isNaN(port)) return null;

  return { host, port, user, pass, from };
}

function getTransporter(): Transporter | null {
  // Created fresh on every send (no global cache) so .env changes take
  // effect after a restart without a stale transporter keeping old creds.
  const config = getSmtpConfig();
  if (!config) return null;

  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465, // 465 = implicit TLS, 587 = STARTTLS
    // Force STARTTLS upgrade on non-465 ports — without it a misconfigured
    // server could silently downgrade to plaintext and leak the app password.
    requireTLS: true,
    auth: { user: config.user, pass: config.pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
}

export function isEmailConfigured(): boolean {
  return getSmtpConfig() !== null;
}

export type SendEmailResult = {
  ok: boolean;
  error?: string;
  messageId?: string;
};

export async function sendEmail(opts: {
  to: string;
  subject: string;
  text?: string;
  html?: string;
}): Promise<SendEmailResult> {
  const config = getSmtpConfig();
  if (!config) {
    return {
      ok: false,
      error:
        "Email is not configured. Set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM in .env",
    };
  }

  const transporter = getTransporter()!;
  try {
    const info = await transporter.sendMail({
      from: `"V-Chitra Admin" <${config.from}>`,
      to: opts.to,
      subject: opts.subject,
      text: opts.text,
      html: opts.html,
    });

    if (info.response && !info.response.startsWith("250")) {
      console.warn("[sendEmail] SMTP accepted but response was:", info.response);
    }

    return { ok: true, messageId: info.messageId };
  } catch (err: unknown) {
    console.error("[sendEmail]", err);
    const errMsg = err instanceof Error ? err.message : "Failed to send email — check SMTP configuration";
    return { ok: false, error: errMsg };
  }
}

/**
 * Build the HTML + plain-text body for the password reset email.
 * The reset link points to /superadmin/reset-password?token=...
 */
export function buildPasswordResetEmail(opts: {
  resetUrl: string;
  adminName?: string;
  expiresInMinutes: number;
}): { subject: string; text: string; html: string } {
  const subject = "V-Chitra Admin — Password Reset Request";
  const name = opts.adminName || "Admin";
  const siteOrigin =
    (process.env.NEXT_PUBLIC_SITE_URL || "https://www.v-chitra.com").replace(/\/+$/, "");

  const text = `Hi ${name},

We received a request to reset your V-Chitra Admin password.

Reset link (valid for ${opts.expiresInMinutes} minutes):
${opts.resetUrl}

If you didn't request this, you can safely ignore this email — your password won't change.

— V-Chitra Admin
${siteOrigin}`.trim();

  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
</head>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 0;">
    <tr>
      <td align="center">
        <table width="100%" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.08);">
          <tr>
            <td style="padding:24px 32px;background:#003CBE;color:#ffffff;">
              <h1 style="margin:0;font-size:20px;font-weight:600;">V-Chitra Admin</h1>
              <p style="margin:4px 0 0;font-size:13px;opacity:0.85;">Password reset request</p>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 16px;font-size:15px;line-height:1.6;">Hi ${name},</p>
              <p style="margin:0 0 16px;font-size:15px;line-height:1.6;">We received a request to reset your admin password. Click the button below to set a new one:</p>
              <table width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0;">
                <tr>
                  <td align="center">
                    <a href="${opts.resetUrl}" style="display:inline-block;background:#003CBE;color:#ffffff;padding:14px 28px;border-radius:10px;text-decoration:none;font-weight:600;font-size:14px;">Reset password</a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#6b7280;">This link expires in <strong>${opts.expiresInMinutes} minutes</strong>.</p>
              <p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#6b7280;">If the button doesn't work, copy and paste this URL into your browser:</p>
              <p style="margin:0 0 24px;padding:12px 14px;background:#f3f4f6;border-radius:8px;font-size:12px;font-family:monospace;word-break:break-all;color:#374151;">${opts.resetUrl}</p>
              <p style="margin:0;font-size:13px;line-height:1.6;color:#6b7280;">If you didn't request this reset, you can safely ignore this email — your password won't change.</p>
              <hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb;">
              <p style="margin:0;font-size:12px;color:#9ca3af;">— V-Chitra Admin</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

  return { subject, text, html };
}
