/**
 * Part 7 — SQLite-based persistent rate limiting.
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
      // Verify the RateLimitEntry table exists in the connected database
      // (works in both PostgreSQL and SQLite with double-quoted identifiers).
      await db.$queryRaw`SELECT 1 FROM "RateLimitEntry" LIMIT 1`;
      useDb = true;
    } catch {
      useDb = false;
    }
    dbChecked = true;
  }

  if (useDb) {
    try {
      // Clean up expired entries for this key (opportunistic)
      await db.$executeRaw`DELETE FROM "RateLimitEntry" WHERE "key" = ${key} AND "windowStart" < ${windowStart}`;

      // Generate a cuid2-style id client-side because raw INSERTs bypass
      // Prisma's @default(cuid()). The id is only used on INSERT (the
      // ON CONFLICT UPDATE branch never touches it).
      const newId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

      // Atomic upsert via ON CONFLICT — concurrent first-time callers
      // both hit the UPSERT and the count is incremented atomically.
      // Double-quoted identifiers preserve mixed-case column/table names in PostgreSQL.
      const nowDate = new Date(now);
      const upserted = await db.$queryRaw<{ count: number; windowStart: Date }[]>`
        INSERT INTO "RateLimitEntry" ("id", "key", "count", "windowStart")
        VALUES (${newId}, ${key}, 1, ${nowDate})
        ON CONFLICT("key") DO UPDATE SET
          "count" = CASE
            WHEN "RateLimitEntry"."windowStart" < ${windowStart} THEN 1
            ELSE "RateLimitEntry"."count" + 1
          END,
          "windowStart" = CASE
            WHEN "RateLimitEntry"."windowStart" < ${windowStart} THEN ${nowDate}
            ELSE "RateLimitEntry"."windowStart"
          END
        RETURNING "count", "windowStart"
      `;

      const entry = upserted[0];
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
      await db.$executeRaw`DELETE FROM "RateLimitEntry" WHERE "key" = ${key}`;
    } catch { /* ignore */ }
  }
}
