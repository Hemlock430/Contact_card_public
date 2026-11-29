/**
 * "More roles & organizations" on a contact card.
 *
 * A card has ONE main role + organization (the `role` / `organization` columns,
 * shown as chips under the name) and, optionally, any number of extra entries:
 * a role, the organization it is at, and that organization's website. The extra
 * entries live in the card's `affiliations` column as a JSON array.
 *
 * This file is pure (no server or browser APIs) so the API, the public card, the
 * vCard export and the admin editor all share exactly the same rules.
 */

export type Affiliation = { role: string; organization: string; website: string };

export const MAX_AFFILIATIONS = 8;
export const AFFILIATION_ROLE_MAX = 80;
export const AFFILIATION_ORG_MAX = 120;
export const WEBSITE_MAX = 400;

/**
 * A usable http(s) website link, or null. A bare domain such as
 * "pashupatipaints.com" or "www.site.com/shop" gets "https://" added, so nobody
 * has to remember to type it. Anything else (mailto:, javascript:, a site path,
 * plain words) is rejected.
 */
export function normalizeWebsite(value: unknown, max = WEBSITE_MAX): string | null {
  if (typeof value !== "string") return null;
  let s = value.trim();
  if (!s) return null;
  if (s.startsWith("//")) s = `https:${s}`;
  else if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s) && /^[^\s/@:]+\.[a-z]{2,}(?:[:/?#]|$)/i.test(s)) s = `https://${s}`;
  if (s.length > max) return null;
  try {
    const u = new URL(s);
    return (u.protocol === "http:" || u.protocol === "https:") && u.hostname.includes(".") ? s : null;
  } catch {
    return null;
  }
}

function clean(v: unknown, max: number): string {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

function makeEntry(role: unknown, organization: unknown, website: unknown): Affiliation | null {
  const r = clean(role, AFFILIATION_ROLE_MAX);
  const o = clean(organization, AFFILIATION_ORG_MAX);
  // A website on its own says nothing about who or where — the entry needs a role or an organization.
  if (!r && !o) return null;
  return { role: r, organization: o, website: normalizeWebsite(website) ?? "" };
}

/** One editor line: "Role|Organization|Website". */
export function parseAffiliationLine(line: string): Affiliation | null {
  const [role = "", organization = "", ...rest] = line.split("|");
  return makeEntry(role, organization, rest.join("|"));
}

export function serializeAffiliationLine(a: Affiliation): string {
  const part = (s: string) => s.replace(/\|/g, " ").replace(/[\r\n]+/g, " ").trim();
  return `${part(a.role)}|${part(a.organization)}|${a.website.replace(/\|/g, "%7C").trim()}`;
}

/**
 * Turns what the editor / an API client sent (one "Role|Organization|Website"
 * line per entry, or an array of lines / {role, organization, website} objects)
 * into the JSON stored on the card. Returns null when there is nothing to store.
 */
export function normalizeAffiliations(raw: unknown): string | null {
  const entries: Affiliation[] = [];
  const add = (e: Affiliation | null) => {
    if (e) entries.push(e);
  };
  if (typeof raw === "string") {
    for (const line of raw.split("\n")) if (line.trim()) add(parseAffiliationLine(line));
  } else if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === "string") add(parseAffiliationLine(item));
      else if (item && typeof item === "object") {
        const o = item as Record<string, unknown>;
        add(makeEntry(o.role, o.organization, o.website));
      }
    }
  }
  return entries.length ? JSON.stringify(entries.slice(0, MAX_AFFILIATIONS)) : null;
}

/** Reads the stored JSON back (tolerates null, bad JSON and hand-edited rows). */
export function parseAffiliations(json: string | null | undefined): Affiliation[] {
  if (!json) return [];
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    const out: Affiliation[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const o = item as Record<string, unknown>;
      const e = makeEntry(o.role, o.organization, o.website);
      if (e) out.push(e);
    }
    return out.slice(0, MAX_AFFILIATIONS);
  } catch {
    return [];
  }
}

/** The editor text ("Role|Organization|Website" per line) for a stored card. */
export function affiliationsToRaw(json: string | null | undefined): string {
  return parseAffiliations(json).map(serializeAffiliationLine).join("\n");
}

/** "Role at Organization" in the shortest natural form. */
export function describeAffiliation(a: Affiliation): string {
  if (a.role && a.organization) return `${a.role} — ${a.organization}`;
  return a.role || a.organization;
}

/** Short display form of a website: "https://www.site.com/shop/" → "site.com/shop". */
export function websiteLabel(url: string): string {
  return url.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
}
