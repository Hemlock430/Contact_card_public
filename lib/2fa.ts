/**
 * 2FA (TOTP) helpers — Google Authenticator compatible.
 *
 * Uses the open TOTP standard (RFC 6238) implemented by `otplib`.
 * The "Google Authenticator" brand is just one app that speaks TOTP —
 * Microsoft Authenticator, Authy, 1Password, Bitwarden all work too.
 *
 * No external API calls: codes are computed locally from a shared secret
 * + the current time, so this works offline and has zero ongoing cost.
 */

import { authenticator } from "otplib";
import QRCode from "qrcode";
import bcrypt from "bcryptjs";
import { randomBytes, createHmac, timingSafeEqual } from "crypto";
import { db } from "./db";

// 30-second window, 6 digits — the Google Authenticator defaults.
// (Don't change these unless you want to break compatibility with the app.)
authenticator.options = {
  step: 30,
  window: 1, // accept the previous + current + next 30s window (clock drift tolerance)
  digits: 6,
};

// Shown as the account name in the authenticator app.
const APP_NAME = "Contact Card Studio";

/** Generate a new base32 secret (32 chars). Store this in the DB on enable. */
export function generateTwoFactorSecret(): string {
  return authenticator.generateSecret(32);
}

/** Build the otpauth:// URL that the QR code encodes. */
export function buildOtpAuthUrl(opts: {
  email: string;
  secret: string;
  issuer?: string;
}): string {
  return authenticator.keyuri(opts.email, opts.issuer || APP_NAME, opts.secret);
}

/** Generate a QR code as a base64 data URI (for <img src="...">). */
export async function generateQrCodeDataUri(otpAuthUrl: string): Promise<string> {
  return QRCode.toDataURL(otpAuthUrl, {
    errorCorrectionLevel: "M",
    margin: 2,
    width: 240,
  });
}

/** Verify a 6-digit code (or 8-digit backup code — call verifyBackupCode separately). */
export function verifyTwoFactorToken(token: string, secret: string): boolean {
  if (!token || !secret) return false;
  // Strip whitespace + non-digits (users paste weird stuff).
  const clean = token.replace(/\D/g, "");
  if (clean.length !== 6) return false;
  try {
    return authenticator.verify({ token: clean, secret });
  } catch {
    return false;
  }
}

// =========================================================
// BACKUP CODES
// =========================================================

const BACKUP_CODE_COUNT = 10;

/**
 * Generate N human-readable backup codes (8 chars each, dashed).
 * Returns the PLAIN codes (to show to the user once) plus their bcrypt hashes (to store).
 */
export async function generateBackupCodes(): Promise<{
  plain: string[];
  hashes: string[];
}> {
  const plain: string[] = [];
  const hashes: string[] = [];

  for (let i = 0; i < BACKUP_CODE_COUNT; i++) {
    // 8 bytes → 16 hex chars → split into 4-4-4-4 for readability.
    const raw = randomBytes(8).toString("hex").toUpperCase();
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}`;
    plain.push(formatted);
    hashes.push(await bcrypt.hash(formatted, 10));
  }

  return { plain, hashes };
}

/**
 * Verify a backup code against the stored hashes WITHOUT consuming it.
 * Only use this where one-time use does not matter; everywhere a code is
 * accepted for authentication call consumeBackupCode() instead.
 */
export async function verifyBackupCode(
  code: string,
  storedHashes: string[]
): Promise<boolean> {
  return (await findBackupCodeIndex(code, storedHashes)) !== -1;
}

/** Parse the JSON backup-code field stored in the DB. Returns [] if missing/malformed. */
export function parseStoredBackupCodes(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((x) => typeof x === "string");
  } catch {
    return [];
  }
}

/** Index of the stored hash that matches `code`, or -1 when none does. */
async function findBackupCodeIndex(code: string, storedHashes: string[]): Promise<number> {
  if (!code || storedHashes.length === 0) return -1;
  const clean = code.trim().toUpperCase();
  for (let i = 0; i < storedHashes.length; i++) {
    try {
      if (await bcrypt.compare(clean, storedHashes[i])) return i;
    } catch {
      // malformed hash — skip
    }
  }
  return -1;
}

/**
 * Verify + consume a backup code in ONE atomic step. Backup codes are
 * one-time use, so "does this code match?" and "remove the matched hash"
 * must not be separable: a caller that verifies first and deletes later
 * lets two simultaneous requests with the same code both pass.
 *
 * How it stays atomic on both supported databases:
 *   1. The stored JSON blob is read and the code is verified against its
 *      hashes. bcrypt is slow, so this deliberately happens OUTSIDE any
 *      transaction (inside one, parallel requests queue up on SQLite and
 *      fail with "database is locked" / P1008 / P2028).
 *   2. The removal is a compare-and-swap: `updateMany` only touches the row
 *      if the stored blob is still byte-identical to what was read. The
 *      concurrent request that consumed the code first has changed the blob,
 *      so this update matches 0 rows and the second use is rejected — also
 *      on PostgreSQL, where a plain SELECT→verify→UPDATE transaction runs
 *      under READ COMMITTED and lets both requests through.
 *
 * If the blob changed because a DIFFERENT code was consumed in the meantime,
 * the code is simply verified again against the fresh list (max 3 rounds).
 *
 * Returns { ok: true, remaining } when the code was consumed exactly once.
 */
export async function consumeBackupCode(
  adminUserId: string,
  code: string
): Promise<{ ok: true; remaining: number } | { ok: false }> {
  for (let round = 0; round < 3; round++) {
    const row = await db.adminUser.findUnique({
      where: { id: adminUserId },
      select: { twoFactorBackupCodes: true },
    });
    const stored = row?.twoFactorBackupCodes ?? null;
    if (!row || stored === null) return { ok: false };

    const storedHashes = parseStoredBackupCodes(stored);
    const index = await findBackupCodeIndex(code, storedHashes);
    if (index === -1) return { ok: false };

    const remaining = storedHashes.filter((_, i) => i !== index);
    const swapped = await db.adminUser.updateMany({
      where: { id: adminUserId, twoFactorBackupCodes: stored },
      data: { twoFactorBackupCodes: JSON.stringify(remaining) },
    });
    if (swapped.count === 1) return { ok: true, remaining: remaining.length };
  }
  return { ok: false };
}

// =========================================================
// TEMP TOKEN (login half-state)
// =========================================================

/**
 * When the user has typed the correct password but 2FA is enabled, we issue a
 * short-lived temp token that identifies them WITHOUT creating a real session.
 * The temp token is only valid for the /api/admin/auth/verify-2fa endpoint.
 *
 * Implementation: HMAC-style token (signed payload) — no DB writes needed.
 * Format: <base64-payload>.<signature>
 *
 * SECURITY: The signing secret MUST come from NEXTAUTH_SECRET or JWT_SECRET
 * env vars. There is NO fallback secret — if neither env var is set in
 * production, this module throws at load time (preventing the previous
 * "hemlock-2fa-fallback-secret" literal from being used to forge tokens
 * for any uid). In development we also throw, because silently allowing
 * a known-public secret to sign 2FA tokens is a worse failure mode than
 * crashing on boot.
 */
function getTempTokenSecret(): string {
  const secret = process.env.NEXTAUTH_SECRET || process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      "2FA temp-token signing secret is not configured. Set NEXTAUTH_SECRET " +
        "(or JWT_SECRET) to a random string of at least 16 characters before " +
        "starting the app. The previous behavior — falling back to the literal " +
        "string \"hemlock-2fa-fallback-secret\" — let anyone forge a valid " +
        "tempToken for any uid and bypass 2FA entirely."
    );
  }
  return secret;
}

// Lazily-resolved secret — defer the throw until first use so that
// `npx tsc --noEmit` and other dev-only imports don't crash.
let _cachedSecret: string | null = null;
function secret(): string {
  if (_cachedSecret === null) _cachedSecret = getTempTokenSecret();
  return _cachedSecret;
}

const TEMP_TOKEN_TTL_MS = 5 * 60 * 1000; // 5 minutes

export function signTwoFactorTempToken(adminUserId: string): string {
  const payload = {
    uid: adminUserId,
    iat: Date.now(),
    exp: Date.now() + TEMP_TOKEN_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = sign(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifyTwoFactorTempToken(token: string): {
  ok: boolean;
  adminUserId?: string;
  expired?: boolean;
} {
  if (!token || !token.includes(".")) return { ok: false };
  const [payloadB64, sig] = token.split(".");
  if (!payloadB64 || !sig) return { ok: false };
  // Timing-safe comparison — prevents an attacker from distinguishing
  // "wrong signature, early bytes match" from "wrong signature, late
  // bytes match" via response-time side channels.
  if (!safeEqualSig(sig, sign(payloadB64))) return { ok: false };

  try {
    const payload = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf8")
    ) as { uid: string; iat: number; exp: number };
    if (Date.now() > payload.exp) return { ok: false, expired: true };
    if (!payload.uid) return { ok: false };
    return { ok: true, adminUserId: payload.uid };
  } catch {
    return { ok: false };
  }
}

/**
 * Timing-safe equality check for two base64url signature strings.
 * Returns false immediately if lengths differ (HMAC-SHA256 output is
 * always the same length, so length mismatch means wrong-format input).
 */
function safeEqualSig(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  if (bufA.length === 0) return false;
  return timingSafeEqual(bufA, bufB);
}

function sign(input: string): string {
  // Use Node's crypto for a synchronous HMAC-SHA256.
  return createHmac("sha256", secret())
    .update(input)
    .digest("base64url");
}
