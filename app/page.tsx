import { redirect } from "next/navigation";

/**
 * Root entry point. The original public agency homepage was removed with the
 * site itself, so without this file `GET /` fell through to the not-found
 * handler and returned 404. Every visit to `/` is now forwarded straight to
 * the admin login.
 *
 * redirect() in a Server Component issues a 307 (temporary redirect), so
 * browsers will not cache the hop — if a public landing page is ever
 * re-introduced it can be pointed here without stale client caches.
 */
export default function RootPage() {
  redirect("/superadmin/login");
}
