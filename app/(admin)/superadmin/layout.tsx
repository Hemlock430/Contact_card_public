import "@/styles/admin-globals.css";
import { AdminShell } from "@/components/admin/AdminShell";
import { Inter } from "next/font/google";

/**
 * Superadmin layout — static design tokens (the DB-driven AdminAppearance
 * theme system was removed with the rest of the dashboard features).
 * Inter is loaded via next/font/google: self-hosted, preloaded, no
 * render-blocking @import — an inline stylesheet that starts with
 * @import would stall every --admin-* variable when Google Fonts is
 * unreachable, so the font must stay wired through next/font.
 */
const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const cssVars = `
    /* ─── Admin design tokens — light SaaS ────────────────────────────
       Single source of truth for the admin panel's visual system.
       All admin components reference these via var(--admin-*). */
    :root {
      /* Accent — V-Chitra brand blue */
      --admin-primary: #003CBE;
      --admin-primary-hover: #002D96;
      --admin-primary-light: #003CBE12;
      --admin-primary-ring: #003CBE26;
      --admin-secondary: #07CBFD;
      --admin-secondary-hover: #06B1E4;
      --admin-secondary-light: #07CBFD12;
      --admin-button-text: #FFFFFF;
      --admin-icon-color: #003CBE;

      /* Text — high contrast */
      --admin-text-color: #0F172A;
      --admin-text-secondary: #334155;
      --admin-muted-color: #64748B;
      --admin-muted-soft: #94A3B8;

      /* Surfaces */
      --admin-border-color: #E2E8F0;
      --admin-border-soft: #F1F5F9;
      --admin-bg: #F8FAFC;
      --admin-card-bg: #FFFFFF;
      --admin-sidebar-bg: #FFFFFF;
      --admin-sidebar-active: #003CBE;
      --admin-sidebar-active-text: #FFFFFF;

      /* Status colors */
      --admin-danger: #EF4444;
      --admin-danger-light: #FEF2F2;
      --admin-success: #10B981;
      --admin-success-light: #ECFDF5;
      --admin-warning: #F59E0B;
      --admin-warning-light: #FFFBEB;

      /* Typography */
      --admin-text-xs: 12px;
      --admin-text-sm: 13px;
      --admin-text-base: 14px;
      --admin-text-md: 15px;
      --admin-text-lg: 17px;
      --admin-text-xl: 20px;
      --admin-text-2xl: 24px;

      /* Radii */
      --admin-radius-sm: 6px;
      --admin-radius-md: 8px;
      --admin-radius-lg: 12px;
      --admin-radius-xl: 16px;

      /* Shadows */
      --admin-shadow-xs: 0 1px 2px 0 rgba(15, 23, 42, 0.04);
      --admin-shadow-sm: 0 1px 3px 0 rgba(15, 23, 42, 0.06), 0 1px 2px -1px rgba(15, 23, 42, 0.04);
      --admin-shadow-md: 0 4px 6px -1px rgba(15, 23, 42, 0.06), 0 2px 4px -2px rgba(15, 23, 42, 0.04);
      --admin-shadow-lg: 0 10px 15px -3px rgba(15, 23, 42, 0.06), 0 4px 6px -4px rgba(15, 23, 42, 0.04);
      --admin-shadow-focus: 0 0 0 3px var(--admin-primary-ring);
    }

    /* CSS isolation — prevent page-level variables from leaking */
    .admin-root {
      --brand-background: #F8FAFC;
      --brand-text: #0F172A;
      --brand-primary: #003CBE;
      --brand-secondary: #07CBFD;
      --brand-accent: #10B981;
      --brand-blaze: #F59E0B;
      --brand-font-display: var(--font-inter);
      --color-background: #F8FAFC;
      --color-foreground: #0F172A;
      --font-display: var(--font-inter), system-ui, sans-serif;
      --font-body: var(--font-inter), system-ui, sans-serif;
    }

    .admin-root, .admin-root * {
      font-family: var(--font-inter), system-ui, -apple-system, "Segoe UI", sans-serif;
    }
    .admin-root h1, .admin-root h2, .admin-root h3, .admin-root h4, .admin-root .heading {
      font-family: var(--font-inter), system-ui, -apple-system, "Segoe UI", sans-serif;
      font-weight: 600;
      letter-spacing: -0.01em;
    }

    /* Tabular figures in tables/stat cards */
    .admin-root .tabular-nums,
    .admin-root table td,
    .admin-root table th {
      font-variant-numeric: tabular-nums;
    }

    html, body {
      margin: 0;
      padding: 0;
      background: #F8FAFC;
    }
`;

export default function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${inter.variable} admin-root vchitra-admin`} lang="en">
      <style dangerouslySetInnerHTML={{ __html: cssVars }} />
      <AdminShell>{children}</AdminShell>
    </div>
  );
}
