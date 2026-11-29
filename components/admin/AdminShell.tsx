"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import { LogOut, Menu, X, QrCode, User, Images, FolderOpen } from "lucide-react";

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
  /** Shows the number of saved drafts next to the label. */
  showDraftCount?: boolean;
};

const NAV_ITEMS: NavItem[] = [
  { label: "vCards", href: "/superadmin/contact-cards", icon: QrCode },
  { label: "Drafts", href: "/superadmin/drafts", icon: FolderOpen, showDraftCount: true },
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

/** Page names that differ from their web address (the URL /superadmin/contact-cards stays as it is). */
const SEGMENT_LABELS: Record<string, string> = { "contact-cards": "vCards" };

function buildBreadcrumbs(pathname: string | null): { label: string; href?: string }[] {
  if (!pathname || pathname === "/superadmin") {
    return [{ label: "vCards", href: "/superadmin/contact-cards" }];
  }
  const relative = pathname.replace(/^\/superadmin\/?/, "").replace(/\/+$/, "");
  if (!relative) return [{ label: "vCards", href: "/superadmin/contact-cards" }];
  const segments = relative.split("/").filter(Boolean);
  return segments.map((segment, index) => {
    const href = `/superadmin/${segments.slice(0, index + 1).join("/")}`;
    const label =
      SEGMENT_LABELS[segment] ??
      segment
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
  const [draftCount, setDraftCount] = useState(0);

  const isPublicAuthPage = !!pathname && PUBLIC_AUTH_PATHS.has(pathname);
  // A signed-in admin who forgot their current password opens the reset
  // link from My Profile — that page must not bounce them away.
  const allowSignedIn = pathname === "/superadmin/reset-password";

  // Number of saved drafts, shown as a badge on the sidebar "Drafts" item.
  // Refreshed on every page change and whenever a page announces that the
  // cards changed (saved a draft, published, deleted).
  const signedIn = !!user;
  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    const refresh = () => {
      fetch("/api/admin/contact-cards")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (cancelled || !d || !Array.isArray(d.cards)) return;
          setDraftCount(d.cards.filter((c: { isDraft?: boolean }) => c.isDraft).length);
        })
        .catch(() => {});
    };
    const id = window.setTimeout(refresh, 0);
    window.addEventListener("cc:cards-changed", refresh);
    return () => {
      cancelled = true;
      window.clearTimeout(id);
      window.removeEventListener("cc:cards-changed", refresh);
    };
  }, [signedIn, pathname]);

  // Session check on mount + every route change. Deferred to a macrotask
  // so the effect body doesn't synchronously call setState.
  useEffect(() => {
    const id = window.setTimeout(() => {
      fetchAuthMe().then((data) => {
        if (data.ok && data.user) {
          setUser(data.user);
          // Logged-in admins hitting the login page go straight to the cards.
          if (isPublicAuthPage && !allowSignedIn) router.replace("/superadmin/contact-cards");
        } else {
          setUser(null);
          if (!isPublicAuthPage) router.replace("/superadmin/login");
        }
        setLoading(false);
      });
    }, 0);
    return () => window.clearTimeout(id);
  }, [pathname, isPublicAuthPage, allowSignedIn, router]);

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
  const breadcrumbPage = breadcrumbs[breadcrumbs.length - 1]?.label || "vCards";

  // Public auth pages (login / forgot-password / reset-password) render their
  // form for everyone who is NOT signed in — also after the session check has
  // finished. The previous condition also required `loading`, so once
  // /api/admin/auth/me had answered { ok: false } the page fell through to
  // the spinner branch and showed "Redirecting..." forever: the login form
  // was never rendered in a browser and the admin could not sign in.
  // A signed-in admin on one of these pages sees "Redirecting..." until the
  // effect above has moved them to the contact cards.
  if (isPublicAuthPage) {
    if (user && !allowSignedIn) {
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
            <p className="text-[14px] font-semibold text-[var(--admin-text-color,#0F172A)] leading-tight tracking-tight truncate">vCard Studio</p>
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
        className={`fixed top-0 left-0 z-40 h-full w-[256px] pt-14 lg:pt-0 bg-[var(--admin-sidebar-bg,#FFFFFF)] border-r border-[var(--admin-border-color,#E2E8F0)] transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="hidden lg:flex px-5 h-[68px] items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#003CBE] to-[#07CBFD] flex items-center justify-center flex-shrink-0">
            <QrCode size={20} className="text-white" />
          </div>
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-[var(--admin-text-color,#0F172A)] leading-tight truncate">V-Chitra</p>
            <p className="text-[12px] text-[var(--admin-muted-color,#64748B)] leading-tight">vCard</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-4 py-2 pb-40 max-h-[calc(100vh-56px-150px)] lg:max-h-[calc(100vh-68px-150px)]">
          <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--admin-muted-soft,#94A3B8)]">
            Menu
          </p>
          <div className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  style={active ? { color: "#FFFFFF" } : undefined}
                  className={`group flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[14px] font-medium transition-all duration-150 ${
                    active
                      ? "bg-[var(--admin-primary,#003CBE)]"
                      : "text-[var(--admin-text-secondary,#334155)] hover:bg-[var(--admin-border-soft,#F1F5F9)]"
                  }`}
                >
                  <Icon size={18} className={`flex-shrink-0 ${active ? "text-white" : "text-[var(--admin-muted-color,#64748B)] group-hover:text-[var(--admin-primary,#003CBE)]"}`} />
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.showDraftCount && draftCount > 0 && (
                    <span
                      className={`min-w-[22px] px-1.5 py-0.5 rounded-full text-[11px] font-semibold text-center leading-none ${
                        active ? "bg-white/25 text-white" : "bg-slate-200 text-slate-600"
                      }`}
                      aria-label={`${draftCount} saved drafts`}
                    >
                      {draftCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </nav>

        {/* User card + logout — pinned to the sidebar bottom */}
        <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-[var(--admin-border-color,#E2E8F0)] bg-[var(--admin-sidebar-bg,#FFFFFF)] space-y-2">
          <Link
            href="/superadmin/profile"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-3 rounded-xl p-2 hover:bg-[var(--admin-border-soft,#F1F5F9)] transition-colors"
          >
            {user.profileImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.profileImage} alt="" className="w-10 h-10 rounded-full object-cover flex-shrink-0" />
            ) : (
              <div className="w-10 h-10 rounded-full bg-[var(--admin-primary,#003CBE)] flex items-center justify-center text-white font-bold text-[15px] flex-shrink-0">
                {user?.name?.charAt(0).toUpperCase() || "V"}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-[var(--admin-text-color,#0F172A)] leading-tight truncate">{user?.name}</p>
              <p className="text-[12px] text-[var(--admin-muted-color,#64748B)] truncate">{user?.email}</p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={loggingOut}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-[13px] font-medium text-[var(--admin-muted-color,#64748B)] hover:bg-[var(--admin-danger-light,#FEF2F2)] hover:text-[var(--admin-danger,#EF4444)] transition-colors disabled:opacity-60"
          >
            <LogOut size={16} className="flex-shrink-0" />
            <span className="flex-1 text-left">{loggingOut ? "Logging out..." : "Log out"}</span>
          </button>
        </div>
      </aside>

      {/* ─── Page content ─── */}
      <main className="lg:pl-[256px] pt-14 lg:pt-0 min-h-screen min-w-0 overflow-x-hidden">
        <div className="px-4 sm:px-8 py-6 sm:py-8 max-w-[1280px] mx-auto min-w-0">{children}</div>
      </main>
    </div>
  );
}
