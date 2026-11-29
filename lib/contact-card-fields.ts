/**
 * Shared ContactCard payload parsing/normalization.
 *
 * Used by both admin contact-card API routes (POST create + PUT update).
 * The admin form submits textarea "raw" strings for phones/emails/socials
 * (one entry per line) plus plain text fields; the API normalizes them into
 * the JSON arrays stored on the card row. Never trust the client — every
 * field is re-validated and length-capped here.
 */

import { HEX_COLOR_RE } from "@/lib/schemas/common";
import { normalizeAffiliations, normalizeWebsite } from "@/lib/affiliations";
import { normalizeQrStyle } from "@/lib/qr-style";
import { normalizeSectionTitles } from "@/lib/section-titles";

const TITLE_FIELDS = ["titleRoles", "titlePhone", "titleEmail", "titleOffice"] as const;

export const PHONE_TYPES = ["mobile", "whatsapp", "office", "home"] as const;
export const EMAIL_TYPES = ["work", "personal", "home"] as const;

type SocialEntry = { label: string; href: string };

function cleanString(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, max) : null;
}

/** http(s) URL or a site-internal path — the same rule the editor form applies. */
export function cleanUrl(v: unknown, max: number): string | null {
  const s = cleanString(v, max);
  if (!s) return null;
  // "//host/…" is an external URL without a scheme — require an explicit one.
  if (s.startsWith("//")) return null;
  if (s.startsWith("/")) return s;
  try {
    const u = new URL(s);
    return u.protocol === "http:" || u.protocol === "https:" ? s : null;
  } catch {
    return null;
  }
}

/** A hex color (#rgb, #rrggbb or #rrggbbaa) — anything else is discarded rather than stored. */
function cleanHexColor(v: unknown): string | null {
  const s = cleanString(v, 9);
  return s && HEX_COLOR_RE.test(s) ? s : null;
}

/**
 * A textarea value (one entry per line) or an array of entry strings,
 * reduced to trimmed, non-empty lines.
 */
function toLines(raw: unknown): string[] {
  if (typeof raw === "string") {
    return raw.split("\n").map((l) => l.trim()).filter(Boolean);
  }
  if (Array.isArray(raw)) {
    // Objects are ignored on purpose: String(obj) would store "[object Object]".
    return raw.filter((item): item is string => typeof item === "string").map((l) => l.trim()).filter(Boolean);
  }
  return [];
}

function normalizePhones(raw: unknown): string {
  const phones = toLines(raw)
    .map((line) => {
      const [label, number, type] = line.split("|").map((s) => (s || "").trim());
      // Unknown or missing types fall back to mobile — only these three are
      // rendered by the card (phone / WhatsApp / office icons + links).
      const normalizedType = PHONE_TYPES.find((t) => t === type.toLowerCase());
      return {
        label: (label || "Phone").slice(0, 60),
        number: number.slice(0, 40),
        type: normalizedType ?? "mobile",
      };
    })
    .filter((p) => p.number);
  return JSON.stringify(phones.slice(0, 12));
}

function normalizeEmails(raw: unknown): string {
  const emails = toLines(raw)
    .map((line) => {
      const [label, address, type] = line.split("|").map((s) => (s || "").trim());
      const normalizedType = EMAIL_TYPES.find((t) => t === type.toLowerCase());
      return {
        label: (label || "Email").slice(0, 60),
        address: address.slice(0, 160),
        type: normalizedType ?? "work",
      };
    })
    .filter((e) => e.address);
  return JSON.stringify(emails.slice(0, 12));
}

/**
 * Parses one social-links line: "Label: URL", or just a URL.
 *
 * A bare URL must be kept whole — splitting it at its first colon used to
 * turn "https://linkedin.com/in/jane" into the label "https" with the link
 * "//linkedin.com/in/jane". A line without a usable http(s) link is dropped.
 */
function parseSocialLine(line: string): SocialEntry | null {
  const isBareUrl =
    /^[a-z][a-z0-9+.-]*:\/\//i.test(line) || /^(?:mailto|tel):/i.test(line);
  const labelled = isBareUrl ? null : line.match(/^(.{1,60}?)\s*:\s*(.+)$/);

  let label = labelled ? labelled[1].trim() : "";
  let href = labelled ? labelled[2].trim() : line;

  // "linkedin.com/in/jane" and "//linkedin.com/in/jane" are web links too.
  if (href.startsWith("//")) href = `https:${href}`;
  else if (!/^[a-z][a-z0-9+.-]*:/i.test(href) && /^[^\s/]+\.[a-z]{2,}(?:[/?#]|$)/i.test(href)) {
    href = `https://${href}`;
  }

  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;

  // A bare URL (or a legacy entry whose label is just its scheme) is labelled
  // with its host, which is also what the card picks the platform icon by.
  if (!label || /^https?$/i.test(label)) label = url.hostname.replace(/^www\./, "");

  return { label: label.slice(0, 60), href: url.toString().slice(0, 400) };
}

function normalizeSocials(raw: unknown): string {
  const socials = toLines(raw)
    .map(parseSocialLine)
    .filter((s): s is SocialEntry => s !== null);
  return JSON.stringify(socials.slice(0, 12));
}

export function buildCardData(b: Record<string, unknown>) {
  return {
    name: cleanString(b.name, 80) ?? "",
    role: cleanString(b.role, 80) ?? "",
    avatar: cleanUrl(b.avatar, 400),
    bio: cleanString(b.bio, 1000) ?? "",
    phones: normalizePhones(b.phonesRaw ?? b.phones),
    emails: normalizeEmails(b.emailsRaw ?? b.emails),
    officeAddress: cleanString(b.officeAddress, 900),
    websiteUrl: cleanUrl(b.websiteUrl, 400),
    socialLinks: normalizeSocials(b.socialLinksRaw ?? b.socialLinks),
    organization: cleanString(b.organization, 120),
    // Website of the main organization + the extra "role at organization" entries.
    organizationUrl: normalizeWebsite(b.organizationUrl),
    affiliations: normalizeAffiliations(b.affiliationsRaw ?? b.affiliations),
    cardLogoUrl: cleanUrl(b.cardLogoUrl, 400),
    qrCenterIconUrl: cleanUrl(b.qrCenterIconUrl, 400),
    // QR colours / icon shape + size: only a non-default, safe-to-scan style is stored. It is edited in
    // the separate QR window (PUT /api/admin/contact-cards/[id]/qr-style), so a card save that does not
    // mention it must leave the saved QR style alone — the key is only written when it is sent.
    ...("qrStyleRaw" in b || "qrStyle" in b ? { qrStyle: normalizeQrStyle(b.qrStyleRaw ?? b.qrStyle) } : {}),
    // Renamed section headings: the editor sends four plain fields, API clients may send an object.
    sectionTitles: normalizeSectionTitles(
      TITLE_FIELDS.some((f) => f in b)
        ? { roles: b.titleRoles, phone: b.titlePhone, email: b.titleEmail, office: b.titleOffice }
        : b.sectionTitles
    ),
    cardBrandColor: cleanHexColor(b.cardBrandColor),
    footerTextLine1: cleanString(b.footerTextLine1, 120),
    footerTextLine2: cleanString(b.footerTextLine2, 120),
  };
}

export type BuiltCardData = ReturnType<typeof buildCardData>;
