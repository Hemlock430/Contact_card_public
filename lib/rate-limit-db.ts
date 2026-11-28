/**
 * MySQL/MariaDB-backed persistent rate limiting.
 *
 * Replaces the in-memory `new Map()` rate limiters scattered across
 * API routes. This implementation uses a dedicated Prisma model
 * (RateLimitEntry) for persistence — survives server restarts and
 * works across multiple server instances (they share the same database).
 *
 * Everything runs through Prisma's ORM API (no raw SQL): the previous
 * implementation used PostgreSQL `INSERT ... ON CONFLICT ... RETURNING`
 * with double-quoted identifiers, which MySQL/MariaDB reject. The rewrite
 * below is dialect-agnostic and works on MySQL, MariaDB, PostgreSQL and
 * SQLite alike — atomicity is preserved with row-scoped `updateMany` /
 * `update({ count: { increment: 1 } })` statements instead of a single
 * upsert statement.
 *
 * If the RateLimitEntry table doesn't exist yet (fresh install) or the
 * database is unreachable, it gracefully falls back to in-memory rate
 * limiting so the app doesn't crash on first boot.
 */

import { db } from "./db";
import { describeDbError } from "./db";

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
      // Any cheap ORM round-trip proves both "database reachable" and
      // "RateLimitEntry table exists" — dialect-agnostic (no raw SQL).
      await db.rateLimitEntry.findFirst({ select: { id: true } });
      useDb = true;
    } catch (err) {
      // Table missing (fresh install) or DB unreachable → memory fallback.
      // Server-side diagnostic only: the error CLASS, never the message
      // (messages can embed connection details) and never user data.
      const { name, code } = describeDbError(err);
      console.warn(`[rate-limit] DB unavailable, using in-memory fallback (type=${name}${code ? ` code=${code}` : ""})`);
      useDb = false;
    }
    dbChecked = true;
  }

  if (useDb) {
    try {
      const nowDate = new Date(now);

      // Step 1 — atomically reset the counter when its window has expired.
      // updateMany compiles to a single row-scoped UPDATE: no read-modify-
      // write race, and no dialect-specific upsert syntax needed.
      const reset = await db.rateLimitEntry.updateMany({
        where: { key, windowStart: { lt: windowStart } },
        data: { count: 1, windowStart: nowDate },
      });

      if (reset.count === 0) {
        // Step 2 — the row is either in-window or doesn't exist yet.
        // `count: { increment: 1 }` stays atomic inside the database.
        try {
          await db.rateLimitEntry.update({
            where: { key },
            data: { count: { increment: 1 } },
          });
        } catch (err) {
          // P2025 = "record not found" → first hit for this key. Create it;
          // if a concurrent request wins the INSERT (P2002 unique violation)
          // its row is already counted — both paths converge on step 3.
          if ((err as { code?: string }).code === "P2025") {
            try {
              await db.rateLimitEntry.create({
                data: { key, count: 1, windowStart: nowDate },
              });
            } catch (createErr) {
              if ((createErr as { code?: string }).code !== "P2002") throw createErr;
            }
          } else {
            throw err;
          }
        }
      }

      // Step 3 — read back the authoritative row (the equivalent of the
      // old RETURNING clause).
      const entry = await db.rateLimitEntry.findUnique({ where: { key } });
      if (!entry) {
        throw new Error("rate limit row missing after upsert");
      }

      const entryStart = entry.windowStart.getTime();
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
      // Only fall back to in-memory on connection-class errors — a missing
      // table or a one-off constraint race must not permanently disable
      // DB-based rate limiting (that was a security bug in an earlier build).
      const { name, code } = describeDbError(err);
      const isConnectionError =
        code === "P1001" ||
        code === "P1010" ||
        /can't reach database|ECONNREFUSED|ETIMEDOUT/i.test(name);
      if (isConnectionError) {
        useDb = false;
        console.warn(`[rate-limit] DB connection lost, using in-memory fallback (type=${name} code=${code})`);
      } else {
        console.error(`[rate-limit] rate-limit DB error, one-off memory fallback (type=${name} code=${code})`);
      }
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
    } catch { /* ignore — the in-memory key is already cleared */ }
  }
}
