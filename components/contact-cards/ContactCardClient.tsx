"use client";

import { useState } from "react";
import { SOCIAL_ICON_PATHS } from "@/lib/social-icons";
import { describeAffiliation, websiteLabel, type Affiliation } from "@/lib/affiliations";
import type { SectionTitles } from "@/lib/section-titles";

/**
 * ContactCardClient — the interactive contact card rendered on the
 * hidden public route /contact/[code]?sharer_id=X.
 *
 * Features:
 *   - Save contact — links to the server-side vCard route
 *     (/contact/<code>/vcard?sharer_id=...). Visiting that URL is what
 *     opens the phone's native "add to contacts" sheet/tab (iOS contact
 *     preview, Android Contacts app) — far more reliable than a Blob
 *     download, which just drops a file into Downloads on most phones.
 *   - Team photo (avatar) — the QR code was removed from the public card
 *     on purpose (admins can still download it from the card editor)
 *   - Phone rows (mobile/whatsapp/office) with clickable tel:/wa.me links
 *   - Email rows (work/personal) with mailto: links
 *   - Office address row (opens Google Maps)
 *   - Personal website row (opens in new tab)
 *   - Social links row (opens in new tab)
 *
 * Self-contained: this component renders its own <style> block (scoped
 * via the .cc-* class prefix) so the contact-card page needs no global CSS.
 *
 * The page uses plain <img> tags (no next/image) so the card renders even
 * when the image optimizer is disabled.
 */

type PhoneEntry = { label: string; number: string; type: string };
type EmailEntry = { label: string; address: string; type: string };
type SocialEntry = { label: string; href: string };

export type ContactCardData = {
  name: string;
  role: string;
  organization: string;
  /** Website of the main organization: the organization chip links to it. */
  organizationUrl: string;
  /** Extra roles / organizations (each with its own optional website). */
  affiliations: Affiliation[];
  /** Heading of each section (the card's own title, or the default). */
  sectionTitles: SectionTitles;
  bio: string;
  avatar: string;
  phones: PhoneEntry[];
  emails: EmailEntry[];
  officeAddress: string;
  /** Optional Google Maps link; when set, "Get Directions" opens it. */
  officeMapsUrl?: string;
  websiteUrl: string;
  socials: SocialEntry[];
  // Card URL secrets — used to build the server-side vCard link below.
  cardCode: string;
  sharerId: string;
  publicUrl: string;
  siteName: string;
  // top-left brand logo links to the global site homepage.
  // siteUrl: the public site URL (e.g. https://v-chitra.com). Logo clicks navigate here.
  // studioLogoUrl: optional admin-uploaded logo image. When set, render the
  //   image instead of the "V" mark + siteName text fallback.
  //   : the per-team cardLogoUrl overrides the global studioLogoUrl
  //   (the page already resolves this before passing data here).
  siteUrl: string;
  studioLogoUrl: string;
  // Two separate footer lines (instead of one combined string).
  // Line 1 is bold, Line 2 is regular. They render on separate lines.
  footerTextLine1: string;
  footerTextLine2: string;
  // the brand color (hex string). Injected as --cc-brand so all
  // brand-colored elements pick it up.
  cardBrandColor: string;
};

// ── Phone + email row icons (inline SVG to match the HTML design) ──
function PhoneIcon() {
  return (
    <svg viewBox="0 0 24 24"><path d="M5 3h4l2 5-2.5 1.5a12 12 0 006 6L16 13l5 2v4a2 2 0 01-2 2A16 16 0 013 5a2 2 0 012-2z" /></svg>
  );
}
// The official WhatsApp logo (filled glyph); it takes the card's colour like the other icons.
function WhatsappIcon() {
  return (
    <svg viewBox="0 0 24 24" className="cc-fill cc-wa" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" /></svg>
  );
}
function OfficeIcon() {
  return (
    <svg viewBox="0 0 24 24"><path d="M5 21V4a1 1 0 011-1h12a1 1 0 011 1v17M3 21h18M9 7h1M14 7h1M9 11h1M14 11h1M10 21v-5h4v5" /></svg>
  );
}
function HomeIcon() {
  return (
    <svg viewBox="0 0 24 24"><path d="M4 21V8l8-5 8 5v13M9 21v-6h6v6" /></svg>
  );
}
function FaxIcon() {
  return (
    <svg viewBox="0 0 24 24"><path d="M7 8V3h10v5M7 18H5a2 2 0 01-2-2v-6a2 2 0 012-2h14a2 2 0 012 2v6a2 2 0 01-2 2h-2M7 14h10v7H7z" /></svg>
  );
}
// There is no "fax" phone type, so a fax number is recognised by its label.
function PhoneRowIcon({ type, label }: { type: string; label: string }) {
  if (/\bfax\b/i.test(label)) return <FaxIcon />;
  if (type === "whatsapp") return <WhatsappIcon />;
  if (type === "office") return <OfficeIcon />;
  if (type === "home") return <HomeIcon />;
  return <PhoneIcon />;
}
function EmailIcon() {
  return (
    <svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></svg>
  );
}
function MapIcon() {
  return (
    <svg viewBox="0 0 24 24"><path d="M12 21s7-5.3 7-10a7 7 0 10-14 0c0 4.7 7 10 7 10z" /><circle cx="12" cy="11" r="2.4" /></svg>
  );
}
function GlobeIcon() {
  return (
    <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a15 15 0 010 18 15 15 0 010-18" /></svg>
  );
}
function BriefcaseIcon() {
  return (
    <svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a2 2 0 012-2h2a2 2 0 012 2v2M3 13h18" /></svg>
  );
}
function ArrowUpRightIcon() {
  return (
    <svg viewBox="0 0 24 24"><path d="M7 17L17 7M8 7h9v9" /></svg>
  );
}
function ChevronIcon() {
  return (
    <svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" /></svg>
  );
}
function SaveIcon() {
  return (
    <svg viewBox="0 0 24 24"><path d="M12 3v12M7 11l5 5 5-5M4 20h16" /></svg>
  );
}
function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4" /></svg>
  );
}

// Social icon by platform. The platform is worked out from the link's host name
// first (facebook.com, youtu.be, x.com …) and then from the link's label, so
// "Web: https://linkedin.com/in/name" still gets the LinkedIn icon. Unknown
// sites get a globe. Icons are the platforms' own logos (see lib/social-icons).
function socialSlug(platform: string, href: string): string | null {
  let host = "";
  try {
    host = new URL(href).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    host = "";
  }
  const label = platform.trim().toLowerCase();
  const has = (...words: string[]) => words.some((w) => host.includes(w) || label.includes(w));
  if (has("tiktok")) return "tiktok";
  if (has("whatsapp") || host === "wa.me") return "whatsapp";
  if (has("telegram") || host === "t.me") return "telegram";
  if (has("instagram")) return "instagram";
  if (has("facebook") || host === "fb.com" || host === "fb.watch" || label === "fb") return "facebook";
  if (has("youtube") || host === "youtu.be" || label === "you tube") return "youtube";
  if (has("linkedin")) return "linkedin";
  if (has("twitter") || host === "x.com" || label === "x") return "x";
  if (has("github")) return "github";
  if (has("behance")) return "behance";
  if (has("dribbble")) return "dribbble";
  if (has("snapchat")) return "snapchat";
  if (has("pinterest") || host === "pin.it") return "pinterest";
  if (has("threads.net", "threads")) return "threads";
  if (has("discord")) return "discord";
  if (has("reddit")) return "reddit";
  if (has("spotify")) return "spotify";
  if (has("medium")) return "medium";
  if (has("twitch")) return "twitch";
  if (has("vimeo")) return "vimeo";
  if (has("messenger") || host === "m.me") return "messenger";
  if (has("soundcloud")) return "soundcloud";
  if (has("tumblr")) return "tumblr";
  return null;
}

function SocialIcon({ platform, href }: { platform: string; href: string }) {
  const slug = socialSlug(platform, href);
  const path = slug ? SOCIAL_ICON_PATHS[slug] : undefined;
  if (path) {
    return (
      <svg viewBox="0 0 24 24" className="cc-fill" aria-hidden="true">
        <path d={path} />
      </svg>
    );
  }
  return <GlobeIcon />;
}

// ── Initials fallback for the avatar (when no image set) ──
function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

// ── Normalize a phone number to tel: format (strip spaces, dashes, parens) ──
function telHref(number: string): string {
  return `tel:${number.replace(/[^\d+]/g, "")}`;
}

// ── Normalize to wa.me format (digits only, keep leading + as the country code) ──
function whatsappHref(number: string): string {
  return `https://wa.me/${number.replace(/[^\d]/g, "")}`;
}

/**
 * CSS values for the card's brand colour. The soft tint is the colour with
 * "1f" (12 % alpha) appended, which is only a valid colour for 6 digits:
 * "#abc" + "1f" is the unrelated colour #abc1f and "#11223344" + "1f" is
 * rejected outright. 3-digit colours are therefore expanded and the alpha
 * of a 4- or 8-digit colour dropped. Returns null for anything that is not a
 * hex colour, which keeps the defaults from CARD_CSS.
 */
function brandVariables(hex: string): { brand: string; soft: string } | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(hex);
  if (!m) return null;
  const digits = m[1];
  const rgb =
    digits.length <= 4
      ? digits.slice(0, 3).replace(/./g, (c) => c + c)
      : digits.slice(0, 6);
  return { brand: `#${rgb}`, soft: `#${rgb}1f` };
}

/**
 * Android only: an "intent" link that makes Chrome open the Contacts app's
 * "Add contact" screen directly, pre-filled with this card's details (name,
 * company, job title, two phones, two emails, address, notes). If the phone
 * cannot handle it, Chrome falls back to the normal .vcf link instead.
 * (A vCard file on Android is otherwise only downloaded, not opened.)
 */
function androidContactIntent(d: ContactCardData, fallbackUrl: string): string {
  const enc = encodeURIComponent;
  const extras: [string, string | undefined][] = [
    ["name", d.name],
    ["company", d.organization],
    ["job_title", d.role],
    ["phone", d.phones[0]?.number],
    ["secondary_phone", d.phones[1]?.number],
    ["email", d.emails[0]?.address],
    ["secondary_email", d.emails[1]?.address],
    ["postal", d.officeAddress],
    [
      "notes",
      [
        d.websiteUrl,
        d.organizationUrl,
        d.bio,
        ...d.affiliations.map((a) => `${describeAffiliation(a)}${a.website ? ` (${a.website})` : ""}`),
      ]
        .filter(Boolean)
        .join("\n"),
    ],
  ];
  const parts = extras
    .filter(([, v]) => v && v.trim())
    .map(([k, v]) => `S.${k}=${enc((v as string).trim().slice(0, 500))}`);
  return `intent:#Intent;action=android.intent.action.INSERT;type=vnd.android.cursor.dir/contact;${parts.join(";")};S.browser_fallback_url=${enc(fallbackUrl)};end`;
}

export default function ContactCardClient({ data }: { data: ContactCardData }) {
  // ── Save contact — server-side vCard link ──
  // A plain <a href> navigation to the .vcf URL is what triggers the
  // phone's native "add to contacts" sheet/tab (iOS contact preview,
  // Android Contacts). No Blob, no manual download step.
  const vcardHref = `/contact/${data.cardCode}/vcard?sharer_id=${data.sharerId}`;

  // iPhone: the plain link below already opens the "Add Contact" sheet.
  // Android: open the Contacts "Add contact" screen directly (see above).
  // Computers have no phone contacts app, so they get the .vcf file.
  // "Share Contact": on phones/tablets it opens the device's own share sheet
  // (WhatsApp, Messages, email, ...). On computers — or when the device has no
  // share sheet — it opens a small menu of sharing options instead.
  const [shareOpen, setShareOpen] = useState(false);
  const [shareNote, setShareNote] = useState("");
  const shareText = data.role ? `${data.name} — ${data.role}` : data.name;
  const shareUrl = data.publicUrl;

  const copyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareNote("Link copied!");
    } catch {
      window.prompt("Copy this link to share the contact:", shareUrl);
    }
    window.setTimeout(() => setShareNote(""), 2200);
  };

  const handleShare = async () => {
    const isPhone =
      typeof navigator !== "undefined" &&
      (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1);
    if (isPhone && typeof navigator.share === "function") {
      try {
        await navigator.share({ title: data.name, text: shareText, url: shareUrl });
        return;
      } catch (err) {
        // The person closed the share sheet: nothing more to do.
        if (err instanceof DOMException && err.name === "AbortError") return;
        // Anything else (sharing blocked): fall through to the menu.
      }
    }
    setShareOpen(true);
  };

  const u = encodeURIComponent(shareUrl);
  const t = encodeURIComponent(shareText);
  const shareTargets: { label: string; href: string }[] = [
    { label: "WhatsApp", href: `https://wa.me/?text=${t}%20${u}` },
    { label: "Telegram", href: `https://t.me/share/url?url=${u}&text=${t}` },
    { label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { label: "X (Twitter)", href: `https://twitter.com/intent/tweet?text=${t}&url=${u}` },
    { label: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}` },
    { label: "Email", href: `mailto:?subject=${t}&body=${t}%0A${u}` },
    { label: "SMS", href: `sms:?&body=${t}%20${u}` },
  ];

  const handleSaveContact = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (typeof navigator === "undefined" || !/Android/i.test(navigator.userAgent)) return;
    e.preventDefault();
    window.location.href = androidContactIntent(data, `${window.location.origin}${vcardHref}`);
  };

  // No duplicates: the WhatsApp number already has its own round button at the top,
  // so it is left out of the Phone list (extra WhatsApp numbers are still listed).
  const firstWaIndex = data.phones.findIndex((p) => p.type === "whatsapp");
  const listedPhones = data.phones.filter((_, i) => i !== firstWaIndex);
  // The website already appears in "Office & web", so a social link whose
  // platform is "Website" is left out of the social row. (Other links are always
  // shown — even if the address happens to equal the website.)
  const listedSocials = data.socials.filter((sc) => sc.label.trim().toLowerCase() !== "website");
  const hasPhones = listedPhones.length > 0;
  const hasEmails = data.emails.length > 0;
  const hasOffice = !!data.officeAddress;
  const hasWebsite = !!data.websiteUrl;

  const brand = data.cardBrandColor ? brandVariables(data.cardBrandColor) : null;

  // ── Quick actions: the five things people do most, one tap each ──
  const callPhone = data.phones.find((p) => p.type !== "whatsapp") || null;
  const waPhone = data.phones.find((p) => p.type === "whatsapp") || null;
  const firstEmail = data.emails[0] || null;
  const mapsHref = data.officeMapsUrl
    ? data.officeMapsUrl
    : hasOffice
      ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(data.officeAddress.replace(/\n/g, ", "))}`
      : "";
  const quick: { key: string; label: string; href: string; external: boolean; icon: React.ReactNode }[] = [];
  if (callPhone) quick.push({ key: "call", label: "Call", href: telHref(callPhone.number), external: false, icon: <PhoneIcon /> });
  if (waPhone) quick.push({ key: "wa", label: "WhatsApp", href: whatsappHref(waPhone.number), external: true, icon: <WhatsappIcon /> });
  if (firstEmail) quick.push({ key: "mail", label: "Email", href: `mailto:${firstEmail.address}`, external: false, icon: <EmailIcon /> });
  if (hasWebsite) quick.push({ key: "web", label: "Website", href: data.websiteUrl, external: true, icon: <GlobeIcon /> });

  // The round buttons up here are only Call, WhatsApp, Email and Website;
  // every social link goes in the row just above the footer.
  const bottomSocials = listedSocials;

  const logoSrc = data.studioLogoUrl
    ? data.studioLogoUrl.startsWith("http") || data.studioLogoUrl.startsWith("/")
      ? data.studioLogoUrl
      : `${data.siteUrl}/${data.studioLogoUrl}`
    : "";

  return (
    <>
      <style>{CARD_CSS}</style>
      {/* The team member's custom brand colour overrides the default
          --cc-brand so buttons, icons, chips and glows pick it up. */}
      {brand && brand.brand.toLowerCase() !== "#c08ab4" && (
        <style>{`:root { --cc-brand: ${brand.brand}; --cc-brand-soft: ${brand.soft}; }`}</style>
      )}
      <main className="cc-page">
        <div className="cc-glow" aria-hidden="true" />
        <div className="cc-wrap">
          {/* Brand row — the in-card logo links to the site. */}
          <header className="cc-top cc-in" style={{ animationDelay: "0ms" }}>
            <a className="cc-logo" href={data.siteUrl || "/"} target="_blank" rel="noopener noreferrer" aria-label={`Visit ${data.siteName} website`}>
              {logoSrc ? (
                <img className="cc-logo-img" src={logoSrc} alt={data.siteName} />
              ) : (
                <>
                  <span className="cc-mark">V</span>
                  {data.siteName}
                </>
              )}
            </a>
          </header>

          {/* Hero — photo, name, role / company, short bio */}
          <section className="cc-hero cc-in" style={{ animationDelay: "60ms" }}>
            <div className="cc-ring">
              {data.avatar ? (
                <img
                  className="cc-avatar-img"
                  src={data.avatar}
                  alt={data.name}
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).style.display = "none";
                  }}
                />
              ) : (
                <div className="cc-avatar-initials">{initials(data.name)}</div>
              )}
            </div>
            <h1 className="cc-name">{data.name}</h1>
            {(data.role || data.organization) && (
              <div className="cc-chips">
                {data.role && <span className="cc-chip cc-chip-role">{data.role}</span>}
                {data.organization &&
                  (data.organizationUrl ? (
                    <a
                      className="cc-chip cc-chip-link"
                      href={data.organizationUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Visit ${websiteLabel(data.organizationUrl)}`}
                    >
                      {data.organization}
                      <ArrowUpRightIcon />
                    </a>
                  ) : (
                    <span className="cc-chip">{data.organization}</span>
                  ))}
              </div>
            )}
            {data.bio && <p className="cc-bio">{data.bio}</p>}
          </section>

          {/* Main actions */}
          <div className="cc-actions cc-in" style={{ animationDelay: "120ms" }}>
            {/* Save Contact: a real navigation to the server-side vCard URL.
                iPhone opens "Add Contact"; Android opens the Contacts screen
                (see handleSaveContact); computers download the .vcf. */}
            <a className="cc-act cc-primary" href={vcardHref} onClick={handleSaveContact}>
              <SaveIcon /> Save Contact
            </a>
            <button type="button" className="cc-act" onClick={() => void handleShare()} aria-label="Share this contact">
              <ShareIcon /> Share Contact
            </button>
          </div>

          {/* One-tap quick actions */}
          {quick.length > 0 && (
            <nav className="cc-quick cc-in" style={{ animationDelay: "180ms" }} aria-label="Quick actions">
              {quick.map((q) => (
                <a
                  key={q.key}
                  className="cc-q"
                  href={q.href}
                  target={q.external ? "_blank" : undefined}
                  rel={q.external ? "noopener noreferrer" : undefined}
                >
                  <span className="cc-q-ico">{q.icon}</span>
                  <span className="cc-q-label">{q.label}</span>
                </a>
              ))}
            </nav>
          )}

          {hasPhones && (
            <section className="cc-panel cc-in" style={{ animationDelay: "240ms" }}>
              <h2 className="cc-label">{data.sectionTitles.phone}</h2>
              {listedPhones.map((p, i) => {
                const href = p.type === "whatsapp" ? whatsappHref(p.number) : telHref(p.number);
                return (
                  <a
                    key={i}
                    className="cc-row"
                    href={href}
                    target={p.type === "whatsapp" ? "_blank" : undefined}
                    rel={p.type === "whatsapp" ? "noopener noreferrer" : undefined}
                  >
                    <span className="cc-ico">
                      <PhoneRowIcon type={p.type} label={p.label} />
                    </span>
                    <span className="cc-rt">
                      <span className="cc-rl">{p.label}</span>
                      <b>{p.number}</b>
                    </span>
                    <span className="cc-chev"><ChevronIcon /></span>
                  </a>
                );
              })}
            </section>
          )}

          {/* More roles & organizations — each with its own optional website. Sits below Phone. */}
          {data.affiliations.length > 0 && (
            <section className="cc-panel cc-in" style={{ animationDelay: "265ms" }}>
              <h2 className="cc-label">{data.sectionTitles.roles}</h2>
              {data.affiliations.map((a, i) => {
                const content = (
                  <>
                    <span className="cc-ico"><BriefcaseIcon /></span>
                    <span className="cc-rt">
                      {a.role && a.organization && <span className="cc-rl">{a.role}</span>}
                      <b>{a.organization || a.role}</b>
                      {a.website && <span className="cc-rd">{websiteLabel(a.website)}</span>}
                    </span>
                    {a.website && <span className="cc-go-ico" aria-hidden="true"><ArrowUpRightIcon /></span>}
                  </>
                );
                return a.website ? (
                  <a
                    key={i}
                    className="cc-row"
                    href={a.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Visit ${a.organization || a.role} website`}
                  >
                    {content}
                  </a>
                ) : (
                  <div key={i} className="cc-row cc-row-static">
                    {content}
                  </div>
                );
              })}
            </section>
          )}

          {hasEmails && (
            <section className="cc-panel cc-in" style={{ animationDelay: "290ms" }}>
              <h2 className="cc-label">{data.sectionTitles.email}</h2>
              {data.emails.map((e, i) => (
                <a key={i} className="cc-row" href={`mailto:${e.address}`}>
                  <span className="cc-ico"><EmailIcon /></span>
                  <span className="cc-rt">
                    <span className="cc-rl">{e.label}</span>
                    <b>{e.address}</b>
                  </span>
                  <span className="cc-chev"><ChevronIcon /></span>
                </a>
              ))}
            </section>
          )}

          {(hasOffice || hasWebsite) && (
            <section className="cc-panel cc-in" style={{ animationDelay: "340ms" }}>
              <h2 className="cc-label">{data.sectionTitles.office}</h2>
              {hasOffice && (
                <a className="cc-row cc-addr" href={mapsHref} target="_blank" rel="noopener noreferrer">
                  <span className="cc-ico"><MapIcon /></span>
                  <span className="cc-rt">
                    <span className="cc-rl">Office address</span>
                    <b>
                      {data.officeAddress.split("\n").map((line, i) => (
                        <span key={i} style={{ display: "block" }}>{line}</span>
                      ))}
                    </b>
                  </span>
                  <span className="cc-go">Get Directions</span>
                </a>
              )}
              {hasWebsite && (
                <a className="cc-row" href={data.websiteUrl} target="_blank" rel="noopener noreferrer">
                  <span className="cc-ico"><GlobeIcon /></span>
                  <span className="cc-rt">
                    <span className="cc-rl">Website</span>
                    <b>{data.websiteUrl.replace(/^https?:\/\//, "").replace(/\/$/, "")}</b>
                  </span>
                  <span className="cc-chev"><ChevronIcon /></span>
                </a>
              )}
            </section>
          )}

          {/* Social media: a row of round logo buttons just above the footer text. */}
          {bottomSocials.length > 0 && (
            <nav className="cc-social-row cc-in" style={{ animationDelay: "390ms" }} aria-label="Social media">
              {bottomSocials.map((sc, i) => (
                <a key={i} className="cc-soc-ico" href={sc.href} target="_blank" rel="noopener noreferrer" aria-label={sc.label} title={sc.label}>
                  <SocialIcon platform={sc.label} href={sc.href} />
                </a>
              ))}
            </nav>
          )}

          {/* Footer: two lines — bold line 1, regular line 2. */}
          <footer className="cc-foot cc-in" style={{ animationDelay: "440ms" }}>
            <div className="cc-foot-line1">{data.footerTextLine1 || data.siteName}</div>
            <div className="cc-foot-line2">{data.footerTextLine2 || "Powered by V-Chitra"}</div>
          </footer>
        </div>

        {shareOpen && (
          <div className="cc-share-overlay" role="dialog" aria-modal="true" aria-label="Share this contact" onClick={() => setShareOpen(false)}>
            <div className="cc-share-sheet" onClick={(e) => e.stopPropagation()}>
              <div className="cc-share-head">
                <span>Share contact</span>
                <button type="button" className="cc-share-close" onClick={() => setShareOpen(false)} aria-label="Close">
                  &times;
                </button>
              </div>
              <div className="cc-share-grid">
                {shareTargets.map((tg) => (
                  <a key={tg.label} className="cc-share-opt" href={tg.href} target="_blank" rel="noopener noreferrer" onClick={() => setShareOpen(false)}>
                    {tg.label}
                  </a>
                ))}
                <button type="button" className="cc-share-opt cc-share-copy" onClick={() => void copyShareLink()}>
                  {shareNote || "Copy link"}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </>
  );
}

// ── All the CSS, scoped to .cc-* classes (the page needs no global CSS) ──
const CARD_CSS = `
/* Typography guard: the public site's global styles must not leak into the card. */
.cc-page,
.cc-page * {
  font-family: Poppins, system-ui, -apple-system, "Segoe UI", sans-serif !important;
  letter-spacing: normal !important;
  text-transform: none !important;
  box-sizing: border-box;
}
.cc-page h1, .cc-page h2 { margin: 0; font-weight: 600 !important; }
.cc-page .cc-label { text-transform: uppercase !important; letter-spacing: .14em !important; }
.cc-page .cc-logo { text-transform: uppercase !important; letter-spacing: .14em !important; }
.cc-page .cc-rl { text-transform: none !important; }

:root {
  /* Dark theme only. */
  --cc-bg: #07080b;
  --cc-surface: #14151a;
  --cc-line: rgba(255, 255, 255, 0.09);
  --cc-text: #f4f2f6;
  --cc-muted: #9a96a3;
  --cc-brand: #c08ab4;
  --cc-brand-soft: rgba(192, 138, 180, 0.12);
}
html { background: var(--cc-bg); }
body {
  margin: 0;
  background: var(--cc-bg) !important;
  color: var(--cc-text) !important;
  font-family: Poppins, system-ui, -apple-system, "Segoe UI", sans-serif !important;
  -webkit-font-smoothing: antialiased;
  -webkit-tap-highlight-color: transparent;
}

.cc-page {
  position: relative;
  min-height: 100vh;
  min-height: 100svh;
  display: flex;
  justify-content: center;
  overflow: hidden;
  color: var(--cc-text);
}
/* Soft glow of the brand colour behind the photo. */
.cc-glow {
  position: absolute;
  top: -160px;
  left: 50%;
  width: 760px;
  height: 560px;
  transform: translateX(-50%);
  pointer-events: none;
  background: radial-gradient(closest-side, var(--cc-brand-soft), transparent 75%);
  opacity: 1;
}
@supports (background: color-mix(in srgb, red 10%, blue)) {
  .cc-glow {
    background: radial-gradient(closest-side, color-mix(in srgb, var(--cc-brand) 34%, transparent), transparent 75%);
  }
}
.cc-wrap {
  position: relative;
  z-index: 1;
  width: 100%;
  max-width: 440px;
  padding: 22px 20px 44px;
}

/* Entrance animation */
@keyframes cc-up {
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: none; }
}
.cc-in { opacity: 0; animation: cc-up .55s cubic-bezier(.2, .7, .2, 1) forwards; }
@media (prefers-reduced-motion: reduce) {
  .cc-in { opacity: 1; animation: none; }
}

/* Top brand row */
.cc-top { display: flex; align-items: center; justify-content: center; padding: 4px 0 6px; }
.cc-logo {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  font-size: 12px;
  font-weight: 500;
  color: var(--cc-muted);
  text-decoration: none;
  transition: color .15s;
}
.cc-logo:hover { color: var(--cc-text); }
.cc-logo-img { height: 30px; width: auto; max-width: 160px; object-fit: contain; display: block; }
.cc-mark {
  width: 26px;
  height: 26px;
  border-radius: 8px;
  background: var(--cc-brand);
  color: #fff;
  display: grid;
  place-items: center;
  font-size: 13px;
  font-weight: 600;
}

/* Hero */
.cc-hero { text-align: center; padding: 18px 0 8px; }
.cc-ring {
  width: 132px;
  height: 132px;
  margin: 0 auto 18px;
  padding: 3px;
  border-radius: 50%;
  background: conic-gradient(from 210deg, var(--cc-brand), rgba(255, 255, 255, 0.85), var(--cc-brand), rgba(255, 255, 255, 0.15), var(--cc-brand));
  box-shadow: 0 14px 50px -14px var(--cc-brand);
}
.cc-avatar-img,
.cc-avatar-initials {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  border: 3px solid var(--cc-bg);
  object-fit: cover;
  background: var(--cc-surface);
  display: block;
}
.cc-avatar-initials {
  display: grid;
  place-items: center;
  font-size: 38px;
  font-weight: 600;
  color: var(--cc-brand);
}
.cc-name {
  font-size: 30px;
  line-height: 1.15;
  letter-spacing: -.02em !important;
  margin-bottom: 12px !important;
}
.cc-chips { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-bottom: 14px; }
.cc-chip {
  padding: 5px 13px;
  border-radius: 999px;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--cc-muted);
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid var(--cc-line);
}
.cc-chip-role {
  color: var(--cc-brand);
  background: var(--cc-brand-soft);
  border-color: var(--cc-brand-soft);
}
@supports (background: color-mix(in srgb, red 10%, blue)) {
  .cc-chip-role { border-color: color-mix(in srgb, var(--cc-brand) 35%, transparent); }
}
/* Organization chip that links to the organization's website */
a.cc-chip-link {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  text-decoration: none;
  cursor: pointer;
  transition: color .15s, background .15s, border-color .15s;
}
a.cc-chip-link svg { width: 12px; height: 12px; stroke: currentColor; fill: none; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; opacity: .7; flex-shrink: 0; }
a.cc-chip-link:hover { color: var(--cc-text); background: var(--cc-brand-soft); border-color: var(--cc-brand); }
a.cc-chip-link:hover svg { opacity: 1; }
.cc-bio {
  margin: 0 auto;
  max-width: 340px;
  font-size: 14px;
  line-height: 1.65;
  color: var(--cc-muted);
}

/* Main buttons */
.cc-actions { display: flex; gap: 10px; padding: 22px 0 6px; }
.cc-act {
  flex: 1;
  min-height: 50px;
  padding: 12px 10px;
  border-radius: 16px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  border: 1px solid var(--cc-line);
  background: rgba(255, 255, 255, 0.04);
  color: var(--cc-text);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  text-decoration: none;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  transition: transform .15s, background .15s, border-color .15s, box-shadow .15s;
}
.cc-act:hover { background: rgba(255, 255, 255, 0.08); border-color: rgba(255, 255, 255, 0.18); }
.cc-act:active { transform: scale(.98); }
.cc-act.cc-primary {
  color: #fff;
  border-color: transparent;
  background: linear-gradient(135deg, var(--cc-brand), var(--cc-brand));
  box-shadow: 0 10px 28px -10px var(--cc-brand);
}
@supports (background: color-mix(in srgb, red 10%, blue)) {
  .cc-act.cc-primary {
    background: linear-gradient(135deg, var(--cc-brand), color-mix(in srgb, var(--cc-brand) 60%, #000));
  }
}
.cc-act.cc-primary:hover { box-shadow: 0 14px 34px -10px var(--cc-brand); filter: brightness(1.06); }
.cc-act svg { width: 18px; height: 18px; stroke: currentColor; fill: none; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; flex-shrink: 0; }

/* Quick actions */
.cc-quick { display: flex; justify-content: center; gap: 16px; padding: 18px 0 8px; flex-wrap: wrap; }
.cc-q {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  min-width: 62px;
  text-decoration: none;
  color: var(--cc-muted);
  font-size: 11.5px;
  font-weight: 500;
  transition: color .15s, transform .15s;
}
.cc-q:hover { color: var(--cc-text); transform: translateY(-2px); }
.cc-q-ico {
  width: 54px;
  height: 54px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--cc-brand);
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--cc-line);
  transition: background .15s, border-color .15s;
}
.cc-q:hover .cc-q-ico { background: var(--cc-brand-soft); border-color: var(--cc-brand); }
.cc-q-ico svg { width: 21px; height: 21px; stroke: currentColor; fill: none; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }

/* Section panels */
.cc-panel {
  margin-top: 14px;
  padding: 6px 6px 8px;
  border-radius: 22px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--cc-line);
}
.cc-label {
  padding: 12px 14px 6px;
  font-size: 10.5px;
  font-weight: 500;
  color: var(--cc-muted);
}
.cc-row {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 11px 12px;
  border-radius: 16px;
  text-decoration: none;
  color: var(--cc-text);
  transition: background .15s;
}
.cc-row:hover { background: rgba(255, 255, 255, 0.05); }
.cc-row:active { background: rgba(255, 255, 255, 0.08); }
.cc-ico {
  width: 42px;
  height: 42px;
  border-radius: 13px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  color: var(--cc-brand);
  background: var(--cc-brand-soft);
}
.cc-ico svg, .cc-chev svg, .cc-soc svg {
  width: 18px;
  height: 18px;
  stroke: currentColor;
  fill: none;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.cc-rt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.cc-rl { font-size: 11.5px; font-weight: 400; color: var(--cc-muted); }
/* website line under an organization name (More roles & organizations) */
.cc-rd { font-size: 12px; font-weight: 400; color: var(--cc-brand); overflow-wrap: anywhere; }
/* small round arrow button at the end of a row that opens a website */
.cc-go-ico {
  flex-shrink: 0;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--cc-brand);
  background: var(--cc-brand-soft);
  border: 1px solid var(--cc-brand-soft);
  transition: background .15s, color .15s, border-color .15s;
}
.cc-go-ico svg { width: 15px; height: 15px; stroke: currentColor; fill: none; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.cc-row:hover .cc-go-ico { background: var(--cc-brand); border-color: var(--cc-brand); color: #fff; }
.cc-row-static { cursor: default; }
.cc-row-static:hover, .cc-row-static:active { background: transparent; }
.cc-rt b {
  font-size: 15px;
  font-weight: 500;
  color: var(--cc-text);
  overflow-wrap: anywhere;
  line-height: 1.4;
}
/* Social media row (just above the footer) */
.cc-social-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
  padding: 30px 0 0;
}
.cc-soc-ico {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  text-decoration: none;
  color: var(--cc-brand);
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--cc-line);
  transition: background .15s, color .15s, border-color .15s, transform .15s;
}
.cc-soc-ico svg { width: 20px; height: 20px; }
.cc-soc-ico svg:not(.cc-fill) { fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
.cc-soc-ico:hover { background: var(--cc-brand); border-color: var(--cc-brand); color: #fff; transform: translateY(-2px); }
/* Filled logos (WhatsApp): override the outline-icon defaults. */
.cc-page svg.cc-fill { fill: currentColor !important; stroke: none !important; }
.cc-go {
  flex-shrink: 0;
  padding: 7px 13px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 500;
  color: var(--cc-brand);
  background: var(--cc-brand-soft);
  border: 1px solid var(--cc-brand-soft);
  transition: background .15s, color .15s, border-color .15s;
}
.cc-row:hover .cc-go { background: var(--cc-brand); border-color: var(--cc-brand); color: #fff; }
.cc-chev { color: var(--cc-muted); display: grid; opacity: .6; transition: transform .15s, opacity .15s; }
.cc-row:hover .cc-chev { transform: translateX(3px); opacity: 1; }

/* Social chips */
.cc-socials { display: flex; flex-wrap: wrap; gap: 8px; padding: 6px 10px 10px; }
.cc-soc {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 9px 14px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
  color: var(--cc-text);
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--cc-line);
  transition: background .15s, border-color .15s, color .15s;
}
.cc-soc svg { width: 16px; height: 16px; color: var(--cc-brand); }
.cc-soc:hover { background: var(--cc-brand-soft); border-color: var(--cc-brand); }

/* Footer */
.cc-foot { padding: 26px 0 4px; text-align: center; }
.cc-foot-line1 { font-size: 12px; font-weight: 600; color: var(--cc-muted); margin-bottom: 3px; }
.cc-foot-line2 { font-size: 11px; font-weight: 400; color: var(--cc-muted); opacity: .7; }

/* Share menu (computers / devices without a share sheet) */
.cc-share-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: rgba(0, 0, 0, 0.6);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  padding: 16px;
}
.cc-share-sheet {
  width: 100%;
  max-width: 420px;
  border-radius: 24px;
  padding: 18px;
  background: var(--cc-surface);
  border: 1px solid var(--cc-line);
  color: var(--cc-text);
}
@media (min-width: 560px) { .cc-share-overlay { align-items: center; } }
.cc-share-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
  font-size: 15px;
  font-weight: 600;
}
.cc-share-close {
  border: none;
  background: transparent;
  color: var(--cc-muted);
  font-size: 26px;
  line-height: 1;
  cursor: pointer;
  padding: 0 4px;
}
.cc-share-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.cc-share-opt {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 13px 8px;
  border-radius: 14px;
  border: 1px solid var(--cc-line);
  background: rgba(255, 255, 255, 0.03);
  color: var(--cc-text);
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
  cursor: pointer;
  transition: border-color .15s, background .15s;
}
.cc-share-opt:hover { border-color: var(--cc-brand); background: var(--cc-brand-soft); }
.cc-share-copy { background: var(--cc-brand); border-color: var(--cc-brand); color: #fff; }
.cc-share-copy:hover { filter: brightness(1.08); background: var(--cc-brand); }

@media (max-width: 380px) {
  .cc-wrap { padding: 18px 14px 36px; }
  .cc-name { font-size: 26px; }
  .cc-quick { gap: 10px; }
  .cc-act { font-size: 13px; }
}
`;
