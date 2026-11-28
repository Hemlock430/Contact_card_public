/**
 * Part 7 — database-backed persistent rate limiting (MySQL/MariaDB via Prisma).
 *
 * Replaces the in-memory `new Map()` rate limiters scattered across
 * API routes. This implementation uses a dedicated Prisma model
 * (RateLimitEntry) for persistence — survives server restarts and
 * works across multiple server instances (since they share the same
 * SQLite database).
 *
 * If the RateLimitEntry table doesn't exist yet (fresh install), it
 * gracefully falls back to in-memory rate limiting so the app doesn't
 * crash on first boot.
 */

import { db } from "./db";

// In-memory fallback (used if the DB table doesn't exist)
const memoryLimiter = new Map<string, { count: number; windowStart: number }>();

let dbChecked = false;
let useDb = true;

/**
 * Check if a rate-limited action should be allowed.
 *
 * @param identifier — IP address, email, or other unique identifier
 * @param action — the action being rate-limited (e.g., "login", "comment")
 * @param maxAttempts — max allowed in the window
 * @param windowMs — the time window in milliseconds
 * @returns { allowed: boolean; remaining: number; retryAfterMs?: number }
 */
export async function checkRateLimit(
  identifier: string,
  action: string,
  maxAttempts: number,
  windowMs: number
): Promise<{ allowed: boolean; remaining: number; retryAfterMs?: number }> {
  const key = `${action}:${identifier}`;
  const now = Date.now();
  const windowStart = new Date(now - windowMs);

  // Check DB availability once
  if (!dbChecked) {
    try {
      // Verify the RateLimitEntry table exists in the connected database.
      await db.rateLimitEntry.findFirst({ select: { id: true } });
      useDb = true;
    } catch {
      useDb = false;
    }
    dbChecked = true;
  }

  if (useDb) {
    try {
      // Drop this key's counter if its window already expired.
      await db.rateLimitEntry.deleteMany({
        where: { key, windowStart: { lt: windowStart } },
      });

      // Atomic upsert + increment (portable: works on MySQL/MariaDB and
      // PostgreSQL; no raw SQL). If the row was just deleted above, a fresh
      // one starts at count 1 with a new window.
      const nowDate = new Date(now);
      const entry = await db.rateLimitEntry.upsert({
        where: { key },
        create: { key, count: 1, windowStart: nowDate },
        update: { count: { increment: 1 } },
        select: { count: true, windowStart: true },
      });

      const entryStart = new Date(entry.windowStart).getTime();
      const inWindow = now - entryStart <= windowMs;

      if (!inWindow) {
        // Should not happen since we just reset windowStart, but guard anyway.
        return { allowed: true, remaining: maxAttempts - 1 };
      }

      if (entry.count > maxAttempts) {
        const retryAfterMs = windowMs - (now - entryStart);
        return { allowed: false, remaining: 0, retryAfterMs };
      }

      return { allowed: true, remaining: Math.max(0, maxAttempts - entry.count) };
    } catch (err) {
      // Only fall back to in-memory on connection-class errors. A P2002
      // (unique constraint) on the previous INSERT path used to permanently
      // disable DB-based rate limiting for the entire process lifetime,
      // effectively turning the limiter off — that was a security bug.
      const msg = (err as Error)?.message ?? "";
      const code = (err as { code?: string })?.code ?? "";
      const isConnectionError =
        code === "P1001" ||
        code === "P1010" ||
        /can't reach database|connection|ECONNREFUSED/i.test(msg);
      if (isConnectionError) {
        useDb = false;
      }
      // Non-connection errors (e.g. ON CONFLICT mismatch) fall through to in-memory.
    }
  }

  // In-memory fallback
  const memEntry = memoryLimiter.get(key);
  if (!memEntry || now - memEntry.windowStart > windowMs) {
    memoryLimiter.set(key, { count: 1, windowStart: now });
    return { allowed: true, remaining: maxAttempts - 1 };
  }

  if (memEntry.count >= maxAttempts) {
    const retryAfterMs = windowMs - (now - memEntry.windowStart);
    return { allowed: false, remaining: 0, retryAfterMs };
  }

  memEntry.count++;
  return { allowed: true, remaining: maxAttempts - memEntry.count };
}

/**
 * Reset the rate limit for a specific identifier + action.
 * Called after a successful action (e.g., correct password clears login attempts).
 */
export async function resetRateLimit(identifier: string, action: string): Promise<void> {
  const key = `${action}:${identifier}`;
  memoryLimiter.delete(key);
  if (useDb) {
    try {
      await db.rateLimitEntry.deleteMany({ where: { key } });
    } catch { /* ignore */ }
  }
}
