import { Metadata } from "next";
import { db } from "@/lib/db";
import ContactCardClient from "@/components/contact-cards/ContactCardClient";
import { getSiteSettings } from "@/lib/site-settings";
import { generateContactCardQrSvg } from "@/lib/contact-card-qr";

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
    select: { sharerId: true, name: true, role: true, organization: true },
  });

  if (!card || !sharer_id || sharer_id !== card.sharerId) {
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
    description: `Contact card for ${name}${role ? ` (${role})` : ""}. Save the contact, scan the QR, or use the share link.`,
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
  //   1. Card must exist.
  //   2. ?sharer_id=... query param must EXACTLY match the card's secret.
  // If either fails → render the "card not found / invalid link" view.
  // We DO NOT redirect (would be a leak vector — an attacker could probe
  // codes + see redirects). Just render an empty-state card.
  if (!card || !sharer_id || sharer_id !== card.sharerId) {
    return (
      <main className="cc-notfound">
        <style>{NOTFOUND_STYLE}</style>
        <div className="cc-notfound-card">
          <div className="cc-notfound-mark">V</div>
          <h1>Contact card not found</h1>
          <p>This link may be invalid, expired, or missing the required share key. Please ask the person who shared it with you for a fresh link or QR code.</p>
        </div>
      </main>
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

  // Generate the card's QR SVG (with circular center logo) server-side from
  // code + sharerId — always in sync with the current public URL.
  let qrCodeDataUrl = "";
  try {
    const qrSvg = await generateContactCardQrSvg({
      code: card.code,
      sharerId: card.sharerId,
      teamName: card.name,
      qrCenterIconUrl: card.qrCenterIconUrl,
      studioLogoUrl: settings.studioLogoUrl || null,
    });
    qrCodeDataUrl = `data:image/svg+xml;base64,${Buffer.from(qrSvg, "utf8").toString("base64")}`;
  } catch {
    /* fall back to initials if QR generation fails */
  }

  // Map the card row to the client component's data shape.
  const data = {
    name: card.name,
    role: card.role,
    organization: card.organization || "",
    bio: card.bio || "",
    avatar: card.avatar || "",
    qrCodeDataUrl,
    phones: parseJsonArray(card.phones, isPhone),
    emails: parseJsonArray(card.emails, isEmail),
    officeAddress: card.officeAddress || "",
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

// ── Inline CSS for the "card not found" state ──
// Kept inline because this page deliberately has no chrome (no global
// stylesheet) — inline keeps it self-contained.
const NOTFOUND_STYLE = `
  /* Dark theme only (matches the contact card itself). */
  .cc-notfound {
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px 16px;
    background: #0d0c0c;
    color: #f2efec;
    font-family: Poppins, system-ui, -apple-system, sans-serif;
  }
  .cc-notfound-card {
    max-width: 420px;
    width: 100%;
    background: #161514;
    border: 1px solid #2a2826;
    border-radius: 18px;
    padding: 40px 28px;
    text-align: center;
    box-shadow: 0 12px 40px rgba(0,0,0,.45);
  }
  .cc-notfound-mark {
    width: 48px;
    height: 48px;
    border-radius: 12px;
    background: #c08ab4;
    color: #fff;
    display: grid;
    place-items: center;
    font-size: 22px;
    font-weight: 600;
    margin: 0 auto 18px;
  }
  .cc-notfound h1 {
    margin: 0 0 10px;
    font-size: 20px;
    font-weight: 500;
    letter-spacing: -.01em;
  }
  .cc-notfound p {
    margin: 0;
    font-size: 14px;
    line-height: 1.6;
    color: #948c85;
  }
`;
