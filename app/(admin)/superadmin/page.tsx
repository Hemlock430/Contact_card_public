import { redirect } from "next/navigation";

/**
 * /superadmin — there is NO dashboard. Authenticated admins land directly
 * on the Contact Cards management page; unauthenticated visitors are sent
 * to the login page (the AdminShell guard handles the redirect).
 */
export default function SuperAdminIndexPage() {
  redirect("/superadmin/contact-cards");
}
