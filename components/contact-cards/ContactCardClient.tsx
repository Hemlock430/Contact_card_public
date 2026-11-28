"use client";

import { useState } from "react";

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
  bio: string;
  avatar: string;
  phones: PhoneEntry[];
  emails: EmailEntry[];
  officeAddress: string;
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
function WhatsappIcon() {
  return (
    <svg viewBox="0 0 24 24"><path d="M21 11.5a8.4 8.4 0 01-12.6 7.3L3 20.5l1.8-5.2A8.5 8.5 0 1121 11.5z" /></svg>
  );
}
function OfficeIcon() {
  return (
    <svg viewBox="0 0 24 24"><path d="M4 21V8l8-5 8 5v13M9 21v-6h6v6" /></svg>
  );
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

// Social icon by platform. `platform` is the link label (or the host name
// for links saved without a label), `href` the link itself — both are matched
// so "Web: https://linkedin.com/in/name" still gets the LinkedIn icon.
function SocialIcon({ platform, href }: { platform: string; href: string }) {
  const p = `${platform} ${href}`.toLowerCase();
  if (p.includes("linkedin")) {
    return (
      <svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M7.5 10.5V17M7.5 7.5v.01M11.5 17v-4a2.5 2.5 0 015 0v4" /></svg>
    );
  }
  if (p.includes("instagram")) {
    return (
      <svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.2" cy="6.8" r=".9" fill="currentColor" /></svg>
    );
  }
  if (p.includes("behance")) {
    return (
      <svg viewBox="0 0 24 24"><path d="M2 6h5.5a2.6 2.6 0 010 5.2H2zM2 11.2h6a2.9 2.9 0 010 5.8H2zM14 13.5h8a4 4 0 10-1.2 3M15.5 6.8h5" /></svg>
    );
  }
  if (p.includes("youtube") || p.includes("you tube")) {
    return (
      <svg viewBox="0 0 24 24"><rect x="2.5" y="5.5" width="19" height="13" rx="4" /><path d="M10.5 9.5l5 2.5-5 2.5z" /></svg>
    );
  }
  if (p.includes("facebook") || /(^|[^a-z])fb([^a-z]|$)/.test(p)) {
    return (
      <svg viewBox="0 0 24 24"><path d="M14.5 21v-8h2.7l.5-3.2h-3.2V7.7c0-.9.3-1.6 1.7-1.6h1.6V3.2A22 22 0 0015.4 3c-2.4 0-4 1.5-4 4.3v2.5H8.6V13h2.8v8z" /></svg>
    );
  }
  // X / Twitter: "x" as a whole word or the x.com host — not every label
  // that merely contains the letter ("Xing", "Nextdoor", …).
  if (p.includes("twitter") || /(^|[^a-z])x([^a-z]|$)|x\.com/.test(p)) {
    return (
      <svg viewBox="0 0 24 24"><path d="M4 4l7.5 10M20 4l-7.6 10.5M4 20l7.5-10M20 20l-7.5-10" /></svg>
    );
  }
  if (p.includes("github")) {
    return (
      <svg viewBox="0 0 24 24"><path d="M9 19c-4.5 1.5-4.5-3-6-3M15 21v-3.5a3 3 0 00-1-2.5c3 0 6-2 6-5 0-1.5-.5-2.5-1-3 .3-1 .3-2 0-3 0 0-1 0-3 1.5-1.5-.5-3.5-.5-5 0C4 5 3 5 3 5c-.3 1-.3 2 0 3-.5.5-1 1.5-1 3 0 3 3 5 6 5a3 3 0 00-1 2.5V21" /></svg>
    );
  }
  if (p.includes("dribbble")) {
    return (
      <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M8 4c4 4 6 9 5 16M19.5 8c-7-1-12 0-15 6M3 14c5-2 10 0 12 6" /></svg>
    );
  }
  if (p.includes("tiktok")) {
    return (
      <svg viewBox="0 0 24 24"><path d="M14 3v11.5a3.5 3.5 0 11-3.5-3.5M14 3c.4 2.5 2 4 4.5 4.2" /></svg>
    );
  }
  if (p.includes("telegram") || p.includes("t.me")) {
    return (
      <svg viewBox="0 0 24 24"><path d="M21.5 4.5L2.5 11.5l6 2.2 2.3 6.3 3.2-4 4.5 3.3z" /><path d="M8.5 13.7l9-6.7" /></svg>
    );
  }
  if (p.includes("whatsapp") || p.includes("wa.me")) return <WhatsappIcon />;
  // Default globe icon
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
    ["notes", [d.websiteUrl, d.bio].filter(Boolean).join("\n")],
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

  const hasPhones = data.phones.length > 0;
  const hasEmails = data.emails.length > 0;
  const hasOffice = !!data.officeAddress;
  const hasWebsite = !!data.websiteUrl;
  const hasSocials = data.socials.length > 0;

  const brand = data.cardBrandColor ? brandVariables(data.cardBrandColor) : null;

  return (
    <>
      <style>{CARD_CSS}</style>
      {/*Inject the team member's custom brand color as a CSS
          custom property override. This overrides the --cc-brand value
          from the static CARD_CSS so all brand-colored elements (buttons,
          icons, role text, section labels) pick up the admin's chosen
          color. Falls back to the default #c08ab4 when no color is set. */}
      {brand && brand.brand.toLowerCase() !== "#c08ab4" && (
        <style>{`:root { --cc-brand: ${brand.brand}; --cc-brand-soft: ${brand.soft}; }`}</style>
      )}
      <main className="cc-card">
        {/*RESTORED the .cc-top row with the V-Chitra logo (top-left
            of the card). The user's marked-up screenshot explicitly says
            "DO NOT REMOVE" next to the in-card logo.
            The public site's own header (with its logo + hamburger) is
            still suppressed — see PublicChromeWrapper.tsx (isContactCardRoute).
            Top-right of the card is intentionally empty — the in-card
            hamburger from  was removed per the user's "REMOVE" annotation
            that pointed at the in-card hamburger (NOT the logo). */}
        <div className="cc-top">
          <a
            className="cc-logo"
            href={data.siteUrl || "/"}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Visit ${data.siteName} website`}
          >
            {data.studioLogoUrl ? (
              <img
                className="cc-logo-img"
                src={data.studioLogoUrl.startsWith("http") || data.studioLogoUrl.startsWith("/") ? data.studioLogoUrl : `${data.siteUrl}${data.studioLogoUrl.startsWith("/") ? "" : "/"}${data.studioLogoUrl}`}
                alt={data.siteName}
              />
            ) : (
              <>
                <span className="cc-mark">V</span>
                {data.siteName}
              </>
            )}
          </a>
        </div>

        <div className="cc-id">
          {/* Team photo (avatar) — round, centered. Falls back to initials. */}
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
          <h1>{data.name}</h1>
          {data.role && <p className="cc-role">{data.role}</p>}
          {data.organization && <p className="cc-org">{data.organization}</p>}
          {data.bio && <p className="cc-bio">{data.bio}</p>}
        </div>

        <div className="cc-actions">
          {/*Single primary "Save to Contact" action — a real navigation to
              the server-side vCard URL (/contact/<code>/vcard?sharer_id=...).
              Visiting a text/vcard URL opens the phone's native save-contact
              sheet/tab directly (iOS contact preview / Android Contacts) —
              no Blob download step. The secondary button shares the card link. */}
          <a className="cc-act cc-primary" href={vcardHref} onClick={handleSaveContact}>
            <SaveIcon /> Save Contact
          </a>
          <button type="button" className="cc-act" onClick={() => void handleShare()} aria-label="Share this contact">
            <ShareIcon /> Share Contact
          </button>
        </div>

        {hasPhones && (
          <div className="cc-group">
            <div className="cc-label">Phone</div>
            {data.phones.map((p, i) => {
              const href = p.type === "whatsapp" ? whatsappHref(p.number) : telHref(p.number);
              return (
                <a key={i} className="cc-row" href={href} target={p.type === "whatsapp" ? "_blank" : undefined} rel={p.type === "whatsapp" ? "noopener noreferrer" : undefined}>
                  <span className="cc-ico">
                    {p.type === "whatsapp" ? <WhatsappIcon /> : p.type === "office" ? <OfficeIcon /> : <PhoneIcon />}
                  </span>
                  <span className="cc-rt"><b>{p.number}</b><span>{p.label}</span></span>
                  <span className="cc-chev"><ChevronIcon /></span>
                </a>
              );
            })}
          </div>
        )}

        {hasEmails && (
          <div className="cc-group">
            <div className="cc-label">Email</div>
            {data.emails.map((e, i) => (
              <a key={i} className="cc-row" href={`mailto:${e.address}`}>
                <span className="cc-ico"><EmailIcon /></span>
                <span className="cc-rt"><b>{e.address}</b><span>{e.label}</span></span>
                <span className="cc-chev"><ChevronIcon /></span>
              </a>
            ))}
          </div>
        )}

        {(hasOffice || hasWebsite) && (
          <div className="cc-group">
            <div className="cc-label">Office &amp; web</div>
            {hasOffice && (
              <a className="cc-row cc-addr" href={`https://maps.google.com/?q=${encodeURIComponent(data.officeAddress.replace(/\n/g, ", "))}`} target="_blank" rel="noopener noreferrer">
                <span className="cc-ico"><MapIcon /></span>
                <span className="cc-rt"><b>{data.officeAddress.split("\n").map((line, i) => (<span key={i} style={{ display: "block" }}>{line}</span>))}</b><span>Get directions</span></span>
                <span className="cc-chev"><ChevronIcon /></span>
              </a>
            )}
            {hasWebsite && (
              <a className="cc-row" href={data.websiteUrl} target="_blank" rel="noopener noreferrer">
                <span className="cc-ico"><GlobeIcon /></span>
                <span className="cc-rt"><b>{data.websiteUrl.replace(/^https?:\/\//, "").replace(/\/$/, "")}</b><span>Personal website</span></span>
                <span className="cc-chev"><ChevronIcon /></span>
              </a>
            )}
          </div>
        )}

        {hasSocials && (
          <div className="cc-group">
            <div className="cc-label">Social</div>
            <div className="cc-socials">
              {data.socials.map((s, i) => (
                <a key={i} className="cc-soc" href={s.href} target="_blank" rel="noopener noreferrer" aria-label={s.label}>
                  <SocialIcon platform={s.label} href={s.href} />
                </a>
              ))}
            </div>
          </div>
        )}

        {/*Footer now has TWO separate lines:
            Line 1: bold (the site name / organization / custom text)
            Line 2: regular weight (e.g. "Powered by V-Chitra")
            They render on separate lines instead of being joined with " · ". */}
        <div className="cc-foot">
          <div className="cc-foot-line1">{data.footerTextLine1 || data.siteName}</div>
          <div className="cc-foot-line2">{data.footerTextLine2 || "Powered by V-Chitra"}</div>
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

      {/*Removed the share sheet (the QR + copy-link modal was
          removed when the Share button was replaced with "Save to Contact"). */}
    </>
  );
}

// ── All the CSS scoped to .cc-* classes (matches contact-card.html) ──
const CARD_CSS = `
/* Public-site typography leak guard.
   The public site's styles/template.css overrides h1-h6, p, body, .tag, etc.
   with BentonSans Comp Black / Impact / uppercase / tight tracking. Those
   rules are GLOBAL (element selectors) and would leak into the contact-card
   page because the card lives in the same DOM tree.
   This guard resets ALL font properties inside .cc-card to the card's
   intended values (Poppins for body, Segoe UI for headings) using
   !important so it wins over the public overrides. */
.cc-card,
.cc-card * {
  font-family: Poppins, system-ui, -apple-system, "Segoe UI", sans-serif !important;
  letter-spacing: normal !important;
  text-transform: none !important;
  font-weight: 400;
}
.cc-card h1, .cc-card h2, .cc-card h3 {
  font-family: Poppins, system-ui, -apple-system, "Segoe UI", sans-serif !important;
  font-weight: 600 !important;
  letter-spacing: -.01em !important;
  text-transform: none !important;
}
/* Restore the .cc-label / .cc-foot / .cc-logo uppercase + tracking (intentional design) */
.cc-card .cc-label,
.cc-card .cc-foot,
.cc-card .cc-logo {
  text-transform: uppercase !important;
  letter-spacing: .14em !important;
}

:root{
  /* Dark theme only (the user removed the light theme). The card
     is dark regardless of the visitor's OS theme or browser preferences.
     These were the same values from the old :root[data-theme="dark"]
     block — moved to the default :root so they always apply. */
  --cc-bg:#0d0c0c; --cc-surface:#161514; --cc-line:#2a2826;
  --cc-text:#f2efec; --cc-muted:#948c85;
  --cc-brand:#c08ab4; --cc-brand-soft:rgba(192,138,180,.12);
  --cc-shadow:0 1px 2px rgba(0,0,0,.4),0 12px 40px rgba(0,0,0,.45);
}
body {
  margin: 0;
  /* Force the contact-card body bg to --cc-bg (the dark card bg).
     The global public-site CSS sets body background-color: var(--base) which
     is the main site's dark base (#0F0F0F — slightly different from the
     card's #0D0C0C). !important ensures the card's bg wins so the card
     sits on its own color instead of sitting on the main site's slightly
     different dark. */
  background: var(--cc-bg) !important;
  color: var(--cc-text) !important;
  font-family: Poppins, system-ui, -apple-system, "Segoe UI", sans-serif !important;
  font-weight: 300;
  -webkit-font-smoothing: antialiased;
  padding: 24px 16px 56px;
  display: flex;
  justify-content: center;
}
.cc-card {
  width: 100%;
  max-width: 420px;
  /* No box: the content sits straight on the black page background. */
  background: transparent;
  border: none;
  border-radius: 0;
  box-shadow: none;
  overflow: hidden;
}
/* RESTORED .cc-top, .cc-logo, .cc-logo-img, .cc-mark CSS rules.
   The in-card V-Chitra logo (top-left of the contact card) is back.
   The user's marked-up screenshot explicitly said "DO NOT REMOVE" next
   to this logo. The public site's own header (with its separate logo +
   hamburger) is still suppressed via PublicChromeWrapper.tsx. */
.cc-top {
  padding: 22px 24px 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.cc-logo {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 13px;
  letter-spacing: .14em;
  text-transform: uppercase;
  font-weight: 500;
  color: inherit;
  text-decoration: none;
  cursor: pointer;
  transition: opacity .15s;
}
.cc-logo:hover { opacity: .75; }
/* admin-uploaded studio logo image (overrides the "V" mark + text) */
.cc-logo-img {
  height: 26px;
  width: auto;
  max-width: 140px;
  object-fit: contain;
  display: block;
}
.cc-mark {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  background: var(--cc-brand);
  color: #fff;
  display: grid;
  place-items: center;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0;
}
.cc-id {
  padding: 26px 24px 22px;
  text-align: center !important;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}
.cc-avatar-img,
.cc-avatar-initials {
  width: 96px;
  height: 96px;
  border-radius: 50%;
  margin: 0 auto 16px;
  display: block;
  object-fit: cover;
  background: var(--cc-brand-soft);
  border: 1px solid var(--cc-line);
}
.cc-avatar-initials {
  display: grid;
  place-items: center;
  font-size: 30px;
  font-weight: 500;
  color: var(--cc-brand);
}
.cc-card h1 {
  margin: 0;
  font-size: 25px;
  font-weight: 600;
  letter-spacing: -.01em;
  font-family: Poppins, system-ui, -apple-system, "Segoe UI", sans-serif !important;
  text-align: center !important;
  width: 100% !important;
  display: block !important;
}
.cc-role {
  margin: 5px 0 0;
  font-size: 14px;
  color: var(--cc-brand);
  font-weight: 400;
}
.cc-org {
  margin: 2px 0 0;
  font-size: 13px;
  color: var(--cc-muted);
}
.cc-bio {
  margin: 15px auto 0;
  max-width: 300px;
  font-size: 13px;
  line-height: 1.65;
  color: var(--cc-muted);
}
.cc-actions {
  display: flex;
  gap: 9px;
  padding: 0 24px 24px;
}
.cc-act {
  flex: 1;
  padding: 13px 10px;
  border-radius: 11px;
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  border: 1px solid var(--cc-line);
  background: transparent;
  color: var(--cc-text);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  text-decoration: none;
}
.cc-act.cc-primary {
  background: var(--cc-brand);
  border-color: var(--cc-brand);
  color: #fff;
}
.cc-act:active { transform: translateY(1px); }
.cc-act svg,
.cc-row svg,
.cc-soc svg {
  width: 16px;
  height: 16px;
  stroke: currentColor;
  fill: none;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
  flex: none;
}
.cc-group { border-top: 1px solid var(--cc-line); }
.cc-label {
  padding: 16px 24px 8px;
  font-size: 10px;
  letter-spacing: .16em;
  text-transform: uppercase;
  color: var(--cc-muted);
  font-weight: 500;
}
.cc-row {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 11px 24px;
  text-decoration: none;
  color: inherit;
}
.cc-row:hover { background: var(--cc-brand-soft); }
.cc-ico {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: var(--cc-brand-soft);
  color: var(--cc-brand);
  display: grid;
  place-items: center;
  flex: none;
}
.cc-rt { min-width: 0; flex: 1; text-align: left; }
.cc-rt b {
  display: block;
  font-size: 14px;
  font-weight: 400;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cc-rt span {
  display: block;
  font-size: 11px;
  color: var(--cc-muted);
  margin-top: 1px;
}
.cc-chev { color: var(--cc-muted); opacity: .5; }
.cc-addr .cc-rt b {
  white-space: normal;
  font-size: 13px;
  line-height: 1.55;
}
.cc-socials {
  display: flex;
  gap: 9px;
  padding: 14px 24px 22px;
  flex-wrap: wrap;
}
.cc-soc {
  /* (R2) WCAG 2.5.5 minimum 44×44px touch target — bumped from 42px. */
  width: 44px;
  height: 44px;
  border-radius: 12px;
  border: 1px solid var(--cc-line);
  display: grid;
  place-items: center;
  color: var(--cc-muted);
  text-decoration: none;
}
.cc-soc:hover {
  color: var(--cc-brand);
  border-color: var(--cc-brand);
}
.cc-share-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: rgba(0, 0, 0, 0.55);
  padding: 16px;
}
.cc-share-sheet {
  width: 100%;
  max-width: 420px;
  border-radius: 16px;
  padding: 16px;
  background: var(--cc-surface, #161514);
  border: 1px solid var(--cc-line);
  color: var(--cc-text);
}
@media (min-width: 560px) {
  .cc-share-overlay { align-items: center; }
}
.cc-share-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  font-size: 15px;
  font-weight: 600;
}
.cc-share-close {
  border: none;
  background: transparent;
  color: var(--cc-muted);
  font-size: 24px;
  line-height: 1;
  cursor: pointer;
  padding: 0 4px;
}
.cc-share-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.cc-share-opt {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px 8px;
  border-radius: 10px;
  border: 1px solid var(--cc-line);
  background: transparent;
  color: var(--cc-text);
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  text-decoration: none;
  cursor: pointer;
}
.cc-share-opt:hover { border-color: var(--cc-brand); }
.cc-share-copy {
  background: var(--cc-brand);
  border-color: var(--cc-brand);
  color: #fff;
}
.cc-foot {
  border-top: 1px solid var(--cc-line);
  padding: 14px 24px;
  text-align: center;
  font-size: 10px;
  letter-spacing: .14em;
  text-transform: uppercase;
  color: var(--cc-muted);
}
.cc-foot-line1 {
  font-weight: 600;
  color: var(--cc-text);
  margin-bottom: 2px;
}
.cc-foot-line2 {
  font-weight: 400;
  color: var(--cc-muted);
}
@media (max-width: 380px) {
  body { padding: 16px 10px 40px; }
  .cc-top { padding: 18px 16px 0; }
  .cc-id { padding: 22px 16px 18px; }
  .cc-actions { padding: 0 16px 20px; }
  .cc-label { padding: 14px 16px 6px; }
  .cc-row { padding: 10px 16px; gap: 10px; }
  .cc-socials { padding: 12px 16px 18px; }
  .cc-foot { padding: 12px 16px; }
}
`;
