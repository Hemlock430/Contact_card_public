import { existsSync, statSync } from "fs";
import { readFile } from "fs/promises";
import path from "path";
import type { ContactCard } from "@prisma/client";
import { getStoredImage } from "@/lib/stored-images";
import { svgToPng } from "@/lib/svg-validate";
import { splitOfficeAddress } from "@/lib/office-address";
import { describeAffiliation, parseAffiliations } from "@/lib/affiliations";

/**
 * Server-side vCard 3.0 builder for the public contact card.
 *
 * Why server-side: the public "Save to Contact" button links straight to
 * /contact/<code>/vcard?sharer_id=... (a real URL serving text/vcard).
 * Navigating to that URL is what makes the phone open the actual
 * "add to contacts" sheet:
 *   • iOS Safari — renders the contact preview with "Create New Contact /
 *     Add to Existing Contact" buttons.
 *   • Android Chrome — downloads the .vcf and offers "Open with Contacts".
 *   • Desktop — macOS/Windows offer to import into the address book.
 * (A client-side Blob download would just drop a file into Downloads on
 * most phones without ever opening the contacts app.)
 */

type PhoneEntry = { label?: string; number: string; type?: string };
type EmailEntry = { label?: string; address: string; type?: string };
type SocialEntry = { label?: string; href: string };

function parseJsonArray<T>(raw: string | null, guard: (v: unknown) => v is T): T[] {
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

/** Escape a text value per RFC 2426 §2.4.2 (\ ; , and newlines). */
function esc(v: string): string {
  return v
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/**
 * Fold long content lines so no line exceeds 75 octets (RFC 2426 §2.6): a
 * line break followed by a space continues the previous line. Folding works
 * on UTF-8 bytes, not JavaScript characters — a line of 74 non-ASCII
 * characters (e.g. a name in Devanagari) is well over 75 octets — and never
 * cuts inside a multi-byte character.
 */
function fold(line: string): string {
  const bytes = Buffer.from(line, "utf8");
  if (bytes.length <= 75) return line;

  const parts: string[] = [];
  let start = 0;
  // First line: 75 octets. Continuation lines: 74 octets + the leading space.
  let limit = 75;
  while (start < bytes.length) {
    let end = Math.min(start + limit, bytes.length);
    // A continuation byte (0b10xxxxxx) means `end` points into a character.
    while (end > start && end < bytes.length && (bytes[end] & 0xc0) === 0x80) end--;
    parts.push(bytes.subarray(start, end).toString("utf8"));
    start = end;
    limit = 74;
  }
  return parts.join("\r\n ");
}

/** Resolve a local avatar path (public/ at build time, or storage/uploads for
 * runtime uploads) — never remote URLs — SSRF-safe. Returns base64 + MIME for
 * the vCard PHOTO property. */
async function loadPhotoDataUrl(avatar: string | null): Promise<{ base64: string; mime: string } | null> {
  if (!avatar || avatar.startsWith("http://") || avatar.startsWith("https://") || avatar.startsWith("data:")) {
    return null;
  }
  const relPath = avatar.replace(/^\//, "");
  // Accept: uploads/<file> (runtime uploads) and img/team/<file>, img/logo/<file>
  // (bundled legacy assets). Anything else — remote, absolute, traversal — rejected.
  const ALLOWED_PREFIXES = ["uploads/", "img/team/", "img/logo/"];
  const matchedPrefix = ALLOWED_PREFIXES.find((p) => relPath.startsWith(p));
  if (!matchedPrefix) return null;
  const rest = relPath.slice(matchedPrefix.length);
  if (rest.includes("/") || rest.includes("..") || !/^[A-Za-z0-9._-]+$/.test(rest)) return null;
  const fileName = relPath.replace(/^uploads\//, "");
  if (!/^[A-Za-z0-9._-]+$/.test(fileName)) return null;

  // Uploaded images live in the database first.
  if (matchedPrefix === "uploads/") {
    const stored = await getStoredImage(fileName);
    if (stored && stored.contentType === "image/svg+xml") {
      // Contact apps can't show an SVG photo: send a PNG drawing of it instead.
      try {
        const png = await svgToPng(stored.data, 512);
        return png.length <= 1_500_000 ? { base64: png.toString("base64"), mime: "image/png" } : null;
      } catch {
        return null;
      }
    }
    if (stored && stored.data.length <= 1_500_000) {
      return { base64: stored.data.toString("base64"), mime: stored.contentType };
    }
  }

  const publicDir = path.resolve(process.cwd(), "public");
  const storageDir = path.resolve(process.cwd(), "storage");
  const candidates = matchedPrefix === "uploads/"
    ? [
        path.resolve(storageDir, "uploads", fileName),
        path.resolve(publicDir, "uploads", fileName),
      ]
    : [path.resolve(publicDir, relPath)];
  for (const localPath of candidates) {
    if (!localPath.startsWith(storageDir + path.sep) && !localPath.startsWith(publicDir + path.sep)) return null;
    if (!existsSync(localPath)) continue;

    try {
      const stat = statSync(localPath);
      if (!stat.isFile() || stat.size > 1_500_000) continue; // keep .vcf small
      const buffer = await readFile(localPath);
      const ext = path.extname(localPath).toLowerCase();
      const mime =
        ext === ".png" ? "image/png"
        : ext === ".webp" ? "image/webp"
        : "image/jpeg";
      return { base64: buffer.toString("base64"), mime };
    } catch {
      continue;
    }
  }
  return null;
}

export async function buildVCard(card: ContactCard): Promise<string> {
  const phones = parseJsonArray(card.phones, isPhone);
  const emails = parseJsonArray(card.emails, isEmail);
  const socials = parseJsonArray(card.socialLinks, isSocial);

  const fullName = card.name.trim() || "Contact";
  const nameParts = fullName.split(/\s+/);
  const lastName = nameParts.slice(-1).join(" ");
  const firstName = nameParts.slice(0, -1).join(" ");

  const lines: string[] = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    // REV — last modification time of the vCard.
    `REV:${card.updatedAt.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}Z`,
  ];

  if (firstName || lastName) {
    lines.push(`N:${esc(lastName)};${esc(firstName)};;;`);
  }
  lines.push(`FN:${esc(fullName)}`);
  if (card.organization) lines.push(`ORG:${esc(card.organization)}`);
  if (card.role) lines.push(`TITLE:${esc(card.role)}`);

  // vCard type for each phone type the editor offers. Looked up with a
  // plain own-property check: a type taken from stored data such as
  // "constructor" would otherwise hit Object.prototype and end up in the
  // file as "TEL;TYPE=function Object() { [native code] }".
  const telTypeMap: Record<string, string> = {
    mobile: "CELL",
    whatsapp: "CELL",
    office: "WORK,VOICE",
    home: "HOME,VOICE",
  };
  for (const p of phones) {
    const num = p.number.replace(/[^\d+*#]/g, "");
    if (!num) continue;
    const type = p.type && Object.prototype.hasOwnProperty.call(telTypeMap, p.type) ? telTypeMap[p.type] : "CELL";
    lines.push(`TEL;TYPE=${type}:${num}`);
  }

  for (const e of emails) {
    const type = e.type === "personal" || e.type === "home" ? "HOME" : "WORK";
    lines.push(`EMAIL;TYPE=${type}:${esc(e.address)}`);
  }

  const officeAddress = splitOfficeAddress(card.officeAddress).address;
  if (officeAddress) {
    // ADR always has exactly seven components (RFC 2426 §3.3.1): post office
    // box; extended address; street; locality; region; postal code; country.
    // The card stores one free-text address, so it goes into the street
    // component with its line breaks kept ("\n") and the other six stay
    // empty. Splitting the text on commas and newlines used to produce a
    // 9- or 10-component value that contact apps read as a malformed address.
    lines.push(`ADR;TYPE=WORK:;;${esc(officeAddress.trim())};;;;`);
  }

  if (card.websiteUrl) lines.push(`URL:${esc(card.websiteUrl)}`);
  // Websites of the organizations (main one + the extra roles), once each.
  const moreRoles = parseAffiliations(card.affiliations);
  const orgSites = [card.organizationUrl, ...moreRoles.map((a) => a.website)].filter(
    (u, i, all): u is string => !!u && u !== card.websiteUrl && all.indexOf(u) === i
  );
  for (const site of orgSites) lines.push(`URL;TYPE=WORK:${esc(site)}`);
  for (const s of socials) {
    if (s.href) {
      // The label is free text, but a vCard TYPE must be a plain token: a
      // label with ";", ":" or a line break would corrupt the property.
      const label = (s.label || "").trim();
      const typeToken = /^[A-Za-z0-9_.-]{1,32}$/.test(label) ? label : "link";
      lines.push(`X-SOCIALPROFILE;TYPE=${typeToken}:${esc(s.href)}`);
    }
  }

  // The bio, plus the extra roles (a vCard has only one TITLE/ORG that contact apps show).
  const note = [
    card.bio,
    moreRoles.length ? `Other roles:\n${moreRoles.map((a) => `• ${describeAffiliation(a)}`).join("\n")}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  if (note) lines.push(`NOTE:${esc(note)}`);

  const photo = await loadPhotoDataUrl(card.avatar);
  if (photo) {
    lines.push(`PHOTO;ENCODING=b;TYPE=${photo.mime.replace("image/", "").toUpperCase()}:${photo.base64}`);
  }

  lines.push("END:VCARD");
  return lines.map(fold).join("\r\n");
}

/** Safe .vcf file name derived from the card name. */
export function vcardFileName(name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return `${slug || "contact"}.vcf`;
}
