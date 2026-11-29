import { Metadata } from "next";
import { db } from "@/lib/db";
import ContactCardClient from "@/components/contact-cards/ContactCardClient";
import CardNotFound from "@/components/public/CardNotFound";
import { getSiteSettings } from "@/lib/site-settings";
import { splitOfficeAddress } from "@/lib/office-address";
import { parseAffiliations } from "@/lib/affiliations";
import { resolveSectionTitles } from "@/lib/section-titles";

// Public route. HIDDEN — no nav links here. Force-dynamic so admin edits
// appear immediately on the next card view (30s cache for light protection).
export const revalidate = 30;

// ── SEO ──
// Per-card title + description, always NOINDEX/NOFOLLOW — the card stays
// hidden from search engines.
export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ sharer_id?: string }>;
}): Promise<Metadata> {
  const { code } = await params;
  const { sharer_id } = await searchParams;

  const card = await db.contactCard.findUnique({
    where: { code },
    select: { isDraft: true, sharerId: true, name: true, role: true, organization: true },
  });

  if (!card || card.isDraft || !sharer_id || sharer_id !== card.sharerId) {
    return {
      title: "Contact Card | V-Chitra",
      description: "Private contact card.",
      robots: { index: false, follow: false },
    };
  }

  const name = card.name;
  const role = card.role;
  const org = card.organization || "V-Chitra";

  return {
    title: `${name}${role ? ` — ${role}` : ""} | ${org}`,
    description: `Contact card for ${name}${role ? ` (${role})` : ""}. Save the contact or use the share link.`,
    robots: { index: false, follow: false },
    openGraph: {
      title: `${name}${role ? ` — ${role}` : ""}`,
      description: `Contact ${name} at ${org}.`,
      type: "profile",
    },
  };
}

// ── Helpers: parse phones/emails/socials JSON strings from the card row ──
type PhoneEntry = { label: string; number: string; type: string };
type EmailEntry = { label: string; address: string; type: string };
type SocialEntry = { label: string; href: string };

function parseJsonArray<T>(raw: string | null | undefined, guard: (v: unknown) => v is T): T[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.filter(guard);
  } catch { /* ignore */ }
  return [];
}

const isPhone = (v: unknown): v is PhoneEntry =>
  typeof v === "object" && v !== null && typeof (v as PhoneEntry).number === "string";
const isEmail = (v: unknown): v is EmailEntry =>
  typeof v === "object" && v !== null && typeof (v as EmailEntry).address === "string";
const isSocial = (v: unknown): v is SocialEntry =>
  typeof v === "object" && v !== null && typeof (v as SocialEntry).href === "string";

// ── Page ──
export default async function ContactCardPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ sharer_id?: string }>;
}) {
  const { code } = await params;
  const { sharer_id } = await searchParams;

  // Look up the contact card by its unique code (self-contained row).
  const card = await db.contactCard.findUnique({ where: { code } });

  // Two-layer security:
  //   1. Card must exist (drafts never render publicly — they 404 here).
  //   2. ?sharer_id=... query param must EXACTLY match the card's secret.
  // If either fails → render the "card not found / invalid link" view.
  // We DO NOT redirect (would be a leak vector — an attacker could probe
  // codes + see redirects). Just render an empty-state card.
  if (!card || card.isDraft || !sharer_id || sharer_id !== card.sharerId) {
    return (
      <CardNotFound
        title="Contact card not found"
        message="This link may be invalid, expired, or missing the required share key."
        hint=""
      />
    );
  }

  // Pull the public site URL + global settings for logo/footer fallbacks.
  const settings = await getSiteSettings();
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
  const publicUrl = `${siteUrl}/contact/${card.code}?sharer_id=${card.sharerId}`;

  // Per-card logo wins over the global studio logo.
  const studioLogoUrl = card.cardLogoUrl || settings.studioLogoUrl;

  // Footer: two editable lines with sensible fallbacks.
  const footerTextLine1 = card.footerTextLine1 || card.organization || settings.siteName;
  const footerTextLine2 = card.footerTextLine2 || `Powered by ${settings.siteName}`;

  // Brand color for the card (falls back to the default dark-theme purple).
  const cardBrandColor = card.cardBrandColor || "#c08ab4";

  // No QR code on the public card — removed on request. Admins can still
  // download the QR as SVG from the card editor (see the admin qr route).

  // Map the card row to the client component's data shape.
  const data = {
    name: card.name,
    role: card.role,
    organization: card.organization || "",
    organizationUrl: card.organizationUrl || "",
    affiliations: parseAffiliations(card.affiliations),
    sectionTitles: resolveSectionTitles(card.sectionTitles),
    bio: card.bio || "",
    avatar: card.avatar || "",
    phones: parseJsonArray(card.phones, isPhone),
    emails: parseJsonArray(card.emails, isEmail),
    officeAddress: splitOfficeAddress(card.officeAddress).address,
    officeMapsUrl: splitOfficeAddress(card.officeAddress).mapsUrl,
    websiteUrl: card.websiteUrl || "",
    socials: parseJsonArray(card.socialLinks, isSocial),
    // The client builds the Save-to-Contact link from code + sharerId:
    // it points at the server-side vCard route, which opens the phone's
    // native "add to contacts" sheet when visited.
    cardCode: card.code,
    sharerId: card.sharerId,
    publicUrl,
    siteName: settings.siteName,
    siteUrl,
    studioLogoUrl,
    footerTextLine1,
    footerTextLine2,
    cardBrandColor,
  };

  return <ContactCardClient data={data} />;
}
