import { randomBytes } from "crypto";
import { db } from "@/lib/db";

/**
 * Contact card codes and the QR short-code redirects.
 *
 * Every card code has the shape `<name-slug>_<8 hex chars>` (for example
 * "hem_723ea7cb"). The printed QR code contains only the 8 hex chars:
 *
 *   /c/<8 hex chars>            and            /q/<first-name>/<8 hex chars>
 *
 * and the redirect resolves that suffix to the full card URL.
 */

/** Short codes are exactly 8 lower-case hex characters (see generateCardCode). */
const SHORT_CODE_RE = /^[a-f0-9]{8}$/;

/**
 * Normalises a short code taken from a URL. Returns null for anything that is
 * not exactly 8 hex characters. This MUST run before a suffix lookup: the
 * lookup compiles to SQL `LIKE '%<code>'`, where `_` and `%` are single- and
 * multi-character wildcards, so an unvalidated value such as "____" or "%"
 * matches every card and hands out its URL together with the sharer secret.
 */
export function normalizeShortCode(raw: string | undefined): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toLowerCase();
  return SHORT_CODE_RE.test(code) ? code : null;
}

/**
 * Generates `<slug>_<8 hex chars>`. Both the full code and the 8-char suffix
 * are guaranteed unique: the redirects look cards up by suffix alone, so two
 * cards sharing a suffix would send both QR codes to the same card.
 */
export async function generateCardCode(shortSlug: string): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const suffix = randomBytes(4).toString("hex");
    const code = `${shortSlug}_${suffix}`;
    const taken = await db.contactCard.findFirst({
      where: { OR: [{ code }, { code: { endsWith: `_${suffix}` } }] },
      select: { id: true },
    });
    if (!taken) return code;
  }
  throw new Error("Could not generate a unique contact card code");
}

/**
 * Finds the card a QR short code points to. `shortCode` must already have
 * been validated with normalizeShortCode(). The oldest card wins if legacy
 * data contains the same suffix twice, so the result does not depend on the
 * database's row order.
 */
export function findCardByShortCode(shortCode: string) {
  return db.contactCard.findMany({
    // Drafts never resolve — a printed QR must not point at an unfinished card.
    where: { code: { endsWith: `_${shortCode}` }, isDraft: false },
    orderBy: { createdAt: "asc" },
    take: 1,
    select: { code: true, sharerId: true },
  });
}

/** Absolute public URL of a card, including the sharer_id secret. */
export function buildCardUrl(card: { code: string; sharerId: string }): string {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
  return `${siteUrl}/contact/${encodeURIComponent(card.code)}?sharer_id=${encodeURIComponent(card.sharerId)}`;
}
