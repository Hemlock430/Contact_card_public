/**
 * Part 6 — CSRF / Origin protection for state-changing requests.
 *
 * Protects POST/PUT/PATCH/DELETE requests from cross-site forgery by
 * validating the Origin header against a whitelist of trusted origins.
 *
 * Usage in API routes:
 *
 *   import { checkOrigin } from "@/lib/csrf";
 *
 *   export async function POST(req: Request) {
 *     const originError = checkOrigin(req);
 *     if (originError) return originError;
 *     // ... rest of handler
 *   }
 *
 * Or as a wrapper:
 *
 *   import { withCsrf } from "@/lib/csrf";
 *   export const POST = withCsrf(async (req: Request) => { ... });
 */

import { NextResponse } from "next/server";

/**
 * Get the list of trusted origins.
 *
 * Trusted origins include:
 *   • NEXT_PUBLIC_SITE_URL (production domain)
 *   • localhost on various ports (development)
 *   • Any additional origins in TRUSTED_ORIGENS env var (comma-separated)
 */
function getTrustedOrigins(): string[] {
  const origins: string[] = [];

  // Production site URL
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (siteUrl) {
    origins.push(siteUrl.replace(/\/+$/, "").toLowerCase());
  }

  // Development localhost
  origins.push("http://localhost:3000");
  origins.push("http://localhost:3001");
  origins.push("http://localhost:3002");
  origins.push("http://127.0.0.1:3000");
  origins.push("http://127.0.0.1:3001");

  // Additional trusted origins
  // (QA L1): env var was misspelled as TRUSTED_ORIGENS — fixed to TRUSTED_ORIGINS.
  const extra = process.env.TRUSTED_ORIGINS;
  if (extra) {
    for (const o of extra.split(",")) {
      origins.push(o.trim().replace(/\/+$/, "").toLowerCase());
    }
  }

  return origins;
}

/**
 * Check the Origin header on a state-changing request.
 *
 * Returns null if the origin is trusted, or a 403 NextResponse if not.
 *
 * For GET/HEAD/OPTIONS requests, returns null (no check needed).
 */
export function checkOrigin(req: Request): NextResponse | null {
  const method = req.method.toUpperCase();

  // Only check state-changing methods
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return null;
  }

  const origin = req.headers.get("origin");
  const referer = req.headers.get("referer");

  // If no Origin header at all, check Referer as fallback.
  // Some browsers/proxies strip Origin on same-origin requests.
  if (!origin && !referer) {
    // Allow requests with no Origin/Referer only in development.
    // In production, this could be a CSRF attempt or a non-browser client.
    if (process.env.NODE_ENV === "development") {
      return null;
    }
    // Check if the request has a cookie — if so, it's likely a browser
    // and we should reject it (CSRF protection). If no cookie, it might
    // be a legitimate API client (e.g., curl, Postman) — allow it.
    const cookie = req.headers.get("cookie");
    if (!cookie) return null; // No cookie = no CSRF risk
    return NextResponse.json(
      { ok: false, error: "Missing Origin header — request rejected (CSRF protection)." },
      { status: 403 }
    );
  }

  const trustedOrigins = getTrustedOrigins();

  // Normalize an origin string to "<protocol>//<host>" (lowercased, no trailing slash).
  // We require EXACT equality against a trusted origin — prefix matching would
  // let "https://example.com.evil.com" bypass a "https://example.com" entry.
  function normalizeOrigin(value: string): string | null {
    try {
      const u = new URL(value);
      return `${u.protocol}//${u.host}`.toLowerCase();
    } catch {
      return null;
    }
  }

  // Check Origin header
  if (origin) {
    const normalized = normalizeOrigin(origin);
    if (normalized && trustedOrigins.includes(normalized)) {
      return null; // Trusted
    }
  }

  // Check Referer header as fallback
  if (referer) {
    const normalized = normalizeOrigin(referer);
    if (normalized && trustedOrigins.includes(normalized)) {
      return null; // Trusted
    }
  }

  return NextResponse.json(
    { ok: false, error: "Cross-origin request rejected (CSRF protection)." },
    { status: 403 }
  );
}

/**
 * Wrap an API handler with CSRF protection.
 *
 * Usage:
 *   export const POST = withCsrf(async (req: Request) => { ... });
 */
export function withCsrf<T extends unknown[]>(
  handler: (req: Request, ...args: T) => Promise<Response> | Response
): (req: Request, ...args: T) => Promise<Response> | Response {
  return async (req: Request, ...args: T) => {
    const originError = checkOrigin(req);
    if (originError) return originError;
    return handler(req, ...args);
  };
}
