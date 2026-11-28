"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { LogOut, Menu, X, QrCode, User, ChevronRight, Images } from "lucide-react";
import { AdminTooltip } from "@/components/admin/ui";

/**
 * AdminShell — minimal SaaS shell for the Contact Card admin.
 *
 * There is NO dashboard: after login the admin lands directly on
 * /superadmin/contact-cards. The sidebar offers exactly three destinations
 * (Contact Cards + Images + My Profile) plus logout. The shell also guards
 * every /superadmin/* page: unauthenticated visitors are bounced to the
 * login page.
 */

type AdminUser = {
  id: string;
  email: string;
  name: string;
  role: "ADMIN" | "SUPER_ADMIN";
  profileImage?: string | null;
};

type NavItem = {
  label: string;
  href: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
};

const NAV_ITEMS: NavItem[] = [
  { label: "Contact Cards", href: "/superadmin/contact-cards", icon: QrCode },
  { label: "Images", href: "/superadmin/images", icon: Images },
  { label: "My Profile", href: "/superadmin/profile", icon: User },
];

// Pages reachable WITHOUT a session. The forgot-password / reset-password
// flow must work for a locked-out admin — they have no session by definition.
const PUBLIC_AUTH_PATHS = new Set([
  "/superadmin/login",
  "/superadmin/forgot-password",
  "/superadmin/reset-password",
]);

/** Fetches the current admin session payload, returning { ok: false } on failure or invalid JSON. */
async function fetchAuthMe(): Promise<{ ok: boolean; user?: AdminUser }> {
  try {
    const r = await fetch("/api/admin/auth/me");
    const text = await r.text();
    if (!text || text.trim().length === 0) return { ok: false };
    return JSON.parse(text);
  } catch {
    return { ok: false };
  }
}

/** Full-screen spinner shown while the session is being checked. */
function AuthSpinner({ label }: { label: string }) {
  return (
    <div className="vchitra-admin min-h-screen bg-[var(--admin-bg,#F9FAFB)] flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="animate-spin w-8 h-8 border-2 border-[var(--admin-primary,#003CBE)] border-t-transparent rounded-full" />
        <p className="text-[15px] text-[var(--admin-muted-color,#64748B)]">{label}</p>
      </div>
    </div>
  );
}

function buildBreadcrumbs(pathname: string | null): { label: string; href?: string }[] {
  if (!pathname || pathname === "/superadmin") {
    return [{ label: "Contact Cards", href: "/superadmin/contact-cards" }];
  }
  const relative = pathname.replace(/^\/superadmin\/?/, "").replace(/\/+$/, "");
  if (!relative) return [{ label: "Contact Cards", href: "/superadmin/contact-cards" }];
  const segments = relative.split("/").filter(Boolean);
  return segments.map((segment, index) => {
    const href = `/superadmin/${segments.slice(0, index + 1).join("/")}`;
    const label = segment
      .replace(/-/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
    const isLast = index === segments.length - 1;
    return isLast ? { label } : { label, href };
  });
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const isPublicAuthPage = !!pathname && PUBLIC_AUTH_PATHS.has(pathname);

  // Session check on mount + every route change. Deferred to a macrotask
  // so the effect body doesn't synchronously call setState.
  useEffect(() => {
    const id = window.setTimeout(() => {
      fetchAuthMe().then((data) => {
        if (data.ok && data.user) {
          setUser(data.user);
          // Logged-in admins hitting the login page go straight to the cards.
          if (isPublicAuthPage) router.replace("/superadmin/contact-cards");
        } else {
          setUser(null);
          if (!isPublicAuthPage) router.replace("/superadmin/login");
        }
        setLoading(false);
      });
    }, 0);
    return () => window.clearTimeout(id);
  }, [pathname, isPublicAuthPage, router]);

  const handleLogout = useCallback(async () => {
    if (loggingOut) return; // prevent double-click
    setLoggingOut(true);
    try {
      await fetch("/api/admin/auth/logout", { method: "POST" });
    } catch {
      // even on failure, send the user to login — they want out
    } finally {
      setUser(null);
      setLoading(true);
      setLoggingOut(false);
      router.replace("/superadmin/login");
    }
  }, [loggingOut, router]);

  const isActive = (href: string) => pathname?.startsWith(href);

  const breadcrumbs = buildBreadcrumbs(pathname);
  const breadcrumbPage = breadcrumbs[breadcrumbs.length - 1]?.label || "Contact Cards";

  // Public auth pages (login / forgot-password / reset-password) render their
  // form for everyone who is NOT signed in — also after the session check has
  // finished. The previous condition also required `loading`, so once
  // /api/admin/auth/me had answered { ok: false } the page fell through to
  // the spinner branch and showed "Redirecting..." forever: the login form
  // was never rendered in a browser and the admin could not sign in.
  // A signed-in admin on one of these pages sees "Redirecting..." until the
  // effect above has moved them to the contact cards.
  if (isPublicAuthPage) {
    if (user) {
      return <AuthSpinner label="Redirecting..." />;
    }
    return <>{children}</>;
  }

  if (loading || !user) {
    return <AuthSpinner label="Loading..." />;
  }

  return (
    <div className="vchitra-admin min-h-screen bg-[var(--admin-bg,#F8FAFC)]">
      {/* ─── Mobile / Tablet header (< lg) ─── */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-50 bg-[var(--admin-card-bg,#FFFFFF)] border-b border-[var(--admin-border-color,#E2E8F0)] px-3 sm:px-4 h-14 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {user.profileImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.profileImage} alt={user?.name || "Admin"} className="w-9 h-9 rounded-full object-cover flex-shrink-0" />
          ) : (
            <div className="w-9 h-9 rounded-full bg-[var(--admin-primary,#003CBE)] flex items-center justify-center text-white font-bold text-[15px] flex-shrink-0">{user?.name?.charAt(0).toUpperCase() || "V"}</div>
          )}
          <div className="min-w-0">
            <p className="text-[14px] font-semibold text-[var(--admin-text-color,#0F172A)] leading-tight tracking-tight truncate">Contact Card Studio</p>
            <p className="text-[11px] text-[var(--admin-muted-color,#64748B)] tracking-wide uppercase font-medium truncate">{breadcrumbPage || "Admin Panel"}</p>
          </div>
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="p-2 rounded-lg hover:bg-[var(--admin-border-soft,#F1F5F9)] text-[var(--admin-muted-color,#64748B)] hover:text-[var(--admin-text-color,#0F172A)] transition-colors min-w-[40px] min-h-[40px] flex items-center justify-center"
            aria-label="Toggle navigation"
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {/* ─── Sidebar ─────────────────────────────────────────────── */}
      <aside
        className={`fixed top-0 left-0 z-40 h-full w-[248px] pt-14 lg:pt-0 bg-[var(--admin-sidebar-bg,#FFFFFF)] border-r border-[var(--admin-border-color,#E2E8F0)] transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="hidden lg:flex px-5 h-[60px] items-center gap-3 border-b border-[var(--admin-border-color,#E2E8F0)]">
          {user.profileImage ? (
            <img src={user.profileImage} alt={user?.name || "Admin"} className="w-[44px] h-[44px] rounded-full object-cover flex-shrink-0" />
          ) : (
            <div className="w-[44px] h-[44px] rounded-full bg-[var(--admin-primary,#003CBE)] flex items-center justify-center text-white font-bold text-[18px] flex-shrink-0">
              {user?.name?.charAt(0).toUpperCase() || "V"}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-[14px] font-semibold text-[var(--admin-text-color,#0F172A)] leading-tight truncate">{user?.name}</p>
            <p className="text-[11px] text-[var(--admin-muted-color,#64748B)] uppercase tracking-wider mt-0.5">Contact Card Studio</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 pb-20 max-h-[calc(100vh-56px-68px)] lg:max-h-[calc(100vh-60px-68px)]">
          <p className="px-3 py-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--admin-muted-soft,#94A3B8)]">
            Manage
          </p>
          <div className="space-y-0.5 mt-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`group flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] transition-all duration-150 ${
                    active
                      ? "bg-[var(--admin-primary,#003CBE)]/[0.06] text-[var(--admin-primary,#003CBE)] font-medium"
                      : "text-[var(--admin-muted-color,#64748B)] hover:bg-[var(--admin-border-soft,#F1F5F9)] hover:text-[var(--admin-text-color,#0F172A)]"
                  }`}
                >
                  <Icon size={16} className={`flex-shrink-0 ${active ? "text-[var(--admin-primary,#003CBE)]" : "text-[var(--admin-muted-soft,#94A3B8)] group-hover:text-[var(--admin-text-color,#0F172A)]"}`} />
                  <span className="flex-1 truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>

        {/* Logout — pinned to the sidebar bottom */}
        <div className="absolute bottom-0 left-0 right-0 p-3 border-t border-[var(--admin-border-color,#E2E8F0)] bg-[var(--admin-sidebar-bg,#FFFFFF)]">
          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={loggingOut}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-[var(--admin-muted-color,#64748B)] hover:bg-[var(--admin-danger-light,#FEF2F2)] hover:text-[var(--admin-danger,#EF4444)] transition-colors disabled:opacity-60"
          >
            <LogOut size={16} className="flex-shrink-0" />
            <span className="flex-1 text-left">{loggingOut ? "Logging out..." : "Log out"}</span>
          </button>
        </div>
      </aside>

      {/* ─── Desktop top bar ─── */}
      <div className="hidden lg:flex fixed top-0 left-[248px] right-0 z-30 h-[60px] bg-[var(--admin-card-bg,#FFFFFF)]/95 backdrop-blur border-b border-[var(--admin-border-color,#E2E8F0)] items-center justify-between px-6">
        <div className="flex items-center gap-1.5 min-w-0">
          <Link href="/superadmin/contact-cards" className="text-[13px] text-[var(--admin-muted-color,#64748B)] hover:text-[var(--admin-primary,#003CBE)] transition-colors">
            Contact Card Studio
          </Link>
          {breadcrumbs.map((crumb, i) => (
            <span key={i} className="flex items-center gap-1.5 min-w-0">
              <ChevronRight size={13} className="text-[var(--admin-muted-soft,#94A3B8)] flex-shrink-0" />
              {crumb.href ? (
                <Link href={crumb.href} className="text-[13px] text-[var(--admin-muted-color,#64748B)] hover:text-[var(--admin-primary,#003CBE)] transition-colors">{crumb.label}</Link>
              ) : (
                <span className="text-[13px] font-medium text-[var(--admin-text-color,#0F172A)] truncate">{crumb.label}</span>
              )}
            </span>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="text-[13px] font-medium text-[var(--admin-text-color,#0F172A)] leading-tight">{user.name}</p>
            <p className="text-[11px] text-[var(--admin-muted-color,#64748B)]">{user.email}</p>
          </div>
          <AdminTooltip content="Log out">
            <button
              type="button"
              onClick={() => void handleLogout()}
              disabled={loggingOut}
              className="p-2 rounded-lg hover:bg-[var(--admin-danger-light,#FEF2F2)] text-[var(--admin-muted-color,#64748B)] hover:text-[var(--admin-danger,#EF4444)] transition-colors disabled:opacity-60"
              aria-label="Log out"
            >
              <LogOut size={16} />
            </button>
          </AdminTooltip>
        </div>
      </div>

      {/* ─── Page content ─── */}
      <main className="lg:pl-[248px] pt-14 lg:pt-[60px] min-h-screen">
        <div className="p-4 sm:p-6 max-w-[1400px] mx-auto">{children}</div>
      </main>
    </div>
  );
}
