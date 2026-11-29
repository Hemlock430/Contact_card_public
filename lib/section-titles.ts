/**
 * Editable headings of the public contact card's sections ("Phone", "Email",
 * "Office & web", "More roles & organizations").
 *
 * Each card can rename them; an empty title keeps the default. Only the changed
 * titles are stored (JSON, on the card's `sectionTitles` column). Pure — shared by
 * the API, the public card and the admin editor.
 */

export const SECTION_TITLE_KEYS = ["roles", "phone", "email", "office"] as const;
export type SectionTitleKey = (typeof SECTION_TITLE_KEYS)[number];
export type SectionTitles = Record<SectionTitleKey, string>;

export const DEFAULT_SECTION_TITLES: SectionTitles = {
  roles: "More roles & organizations",
  phone: "Phone",
  email: "Email",
  office: "Office & web",
};

export const SECTION_TITLE_MAX = 40;

function cleanTitle(v: unknown): string {
  return typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, SECTION_TITLE_MAX) : "";
}

function toObject(raw: unknown): Record<string, unknown> {
  let obj: unknown = raw;
  if (typeof raw === "string") {
    try {
      obj = raw.trim() ? JSON.parse(raw) : null;
    } catch {
      obj = null;
    }
  }
  return obj && typeof obj === "object" && !Array.isArray(obj) ? (obj as Record<string, unknown>) : {};
}

/**
 * What to store: the JSON of only the titles that were changed (not empty, not
 * just the default text), or null when every section keeps its default heading.
 */
export function normalizeSectionTitles(raw: unknown): string | null {
  const o = toObject(raw);
  const changed: Partial<SectionTitles> = {};
  for (const key of SECTION_TITLE_KEYS) {
    const t = cleanTitle(o[key]);
    if (t && t !== DEFAULT_SECTION_TITLES[key]) changed[key] = t;
  }
  return Object.keys(changed).length ? JSON.stringify(changed) : null;
}

/** The heading to show for every section: the card's own title, or the default. */
export function resolveSectionTitles(stored: unknown): SectionTitles {
  const o = toObject(stored);
  const out = { ...DEFAULT_SECTION_TITLES };
  for (const key of SECTION_TITLE_KEYS) {
    const t = cleanTitle(o[key]);
    if (t) out[key] = t;
  }
  return out;
}

/** Only the customised titles, as the editor's four text boxes ("" = default). */
export function sectionTitlesToFields(stored: unknown): Record<SectionTitleKey, string> {
  const o = toObject(stored);
  return {
    roles: cleanTitle(o.roles),
    phone: cleanTitle(o.phone),
    email: cleanTitle(o.email),
    office: cleanTitle(o.office),
  };
}
