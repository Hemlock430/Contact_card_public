import { db } from "@/lib/db";

/**
 * Minimal global site settings — only what contact cards still need:
 *   • siteName      — footer / logo-text fallback on the public card
 *   • studioLogoUrl — global logo fallback (card top-left + QR center icon)
 * Per-card overrides always win over these globals.
 */
export type SiteSettingsLite = {
  siteName: string;
  studioLogoUrl: string;
};

export const SITE_NAME_FALLBACK = "V-Chitra";

export async function getSiteSettings(): Promise<SiteSettingsLite> {
  try {
    const settings = await db.siteSettings.findUnique({
      where: { id: "default" },
      select: { siteName: true, studioLogoUrl: true },
    });
    return {
      siteName: settings?.siteName || SITE_NAME_FALLBACK,
      studioLogoUrl: settings?.studioLogoUrl || "",
    };
  } catch {
    return { siteName: SITE_NAME_FALLBACK, studioLogoUrl: "" };
  }
}
