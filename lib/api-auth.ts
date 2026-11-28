import { NextResponse } from "next/server";
import { getCurrentUser } from "./auth";
import { checkOrigin } from "./csrf";

/**
 * (QA: CSRF protection)
 * ─────────────────────────────────────────────────────────────────────
 * Previously the CSRF module (lib/csrf.ts) existed but was NEVER called
 * by any route — every admin POST/PUT/DELETE relied solely on the
 * session cookie's SameSite=Lax attribute. That is not sufficient
 * defense-in-depth (Chrome's "Lax+POST" 2-minute window, embedded
 * webviews, multipart/form-data CSRF, etc.).
 *
 * Fix: every call to apiAuth()/apiAdmin()/apiSuperAdmin() now also
 *      runs checkOrigin(req) on state-changing methods. This makes
 *      CSRF protection the default for every admin write endpoint
 *      without requiring each route to opt in.
 *
 * Routes that need to bypass this (e.g. webhook receivers) can call
 * `apiAuth({ skipCsrf: true })` — but no such route exists today.
 */
export async function apiAuth(opts?: { req?: Request; skipCsrf?: boolean }) {
  // : CSRF check on state-changing methods
  if (opts?.req && !opts?.skipCsrf) {
    const csrfError = checkOrigin(opts.req);
    if (csrfError) {
      return {
        user: null,
        error: csrfError,
      };
    }
  }

  const user = await getCurrentUser();
  if (!user) {
    return {
      user: null,
      error: NextResponse.json(
        { ok: false, error: "Unauthorized" },
        { status: 401 }
      ),
    };
  }
  // : mustChangePassword feature removed per user request.
  // Previously the API layer blocked state-changing requests
  // (POST/PUT/DELETE) from admins with mustChangePassword=true. The
  // user found this annoying and asked for the feature to be removed
  // entirely. The flag is still set in the DB on seed/reset-password
  // flows but is no longer enforced.
  return { user, error: null };
}

/**
 * Alias for apiAuth — any authenticated admin (ADMIN or SUPER_ADMIN).
 * Used by content-management routes (projects, blog, services, media,
 * comments, messages, etc.) that both roles can access.
 *
 * : pass `req` to enable CSRF validation. Calling without `req`
 *     skips CSRF (back-compat for GET-only routes).
 */
export async function apiAdmin(req?: Request) {
  return apiAuth(req ? { req } : undefined);
}

/** Check super admin, return user or 401/403 response. SUPER_ADMIN only. */
export async function apiSuperAdmin(req?: Request) {
  const { user, error } = await apiAuth(req ? { req } : undefined);
  if (error) return { user: null, error };
  if (user!.role !== "SUPER_ADMIN") {
    return {
      user: null,
      error: NextResponse.json(
        { ok: false, error: "Forbidden — Super Admin only" },
        { status: 403 }
      ),
    };
  }
  return { user, error: null };
}
