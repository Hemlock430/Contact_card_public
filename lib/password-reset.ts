/**
 * Password reset token helpers (forgot-password flow).
 *
 * Flow:
 *   1. Admin clicks "Forgot password?" on the login page → enters their email
 *   2. We generate a 32-byte random token, store its bcrypt HASH in the DB
 *      (never the plain token), and email the plain token as a URL.
 *   3. Admin clicks the URL → /superadmin/reset-password?token=...
 *   4. Token is validated (bcrypt-compare, not expired, not used) → the
 *      "set new password" form is shown.
 *   5. Submit → new bcrypt password hash is stored, ALL sessions revoked,
 *      reset rows consumed (single-use).
 */
import bcrypt from "bcryptjs";
import { randomBytes } from "crypto";
import { db } from "./db";

const RESET_TTL_MS = 15 * 60 * 1000; // 15 minutes

/** Generate a URL-safe random token (43 chars base64url). */
export function generateResetToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Hash a token for storage. bcrypt cost 10 — tokens are short-lived. */
export async function hashResetToken(token: string): Promise<string> {
  return bcrypt.hash(token, 10);
}

/** Delete all reset rows for a given email (called after successful reset). */
export async function consumeResetTokens(email: string): Promise<void> {
  await db.passwordReset
    .deleteMany({ where: { email: email.toLowerCase().trim() } })
    .catch(() => {});
}

/** Cleanup helper — delete expired rows (run opportunistically on each request). */
export async function pruneExpiredResetTokens(): Promise<void> {
  await db.passwordReset
    .deleteMany({ where: { expiresAt: { lt: new Date() } } })
    .catch(() => {});
}

export const RESET_TTL_MINUTES = Math.round(RESET_TTL_MS / 60_000);
export { RESET_TTL_MS };
