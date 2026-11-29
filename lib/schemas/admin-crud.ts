import { z } from "zod";
import {
  optionalHexColorField,
  optionalText,
  optionalUrlField,
  requiredText,
} from "./common";
import { normalizeWebsite } from "@/lib/affiliations";
import { SECTION_TITLE_MAX } from "@/lib/section-titles";

/**
 * Contact card form schema — the card is fully self-contained now:
 * the team member's NAME is typed as free text (the old Team-picker
 * dropdown is gone) and every field is edited from the same form.
 *
 * phonesRaw / emailsRaw / socialLinksRaw are textarea inputs, one entry
 * per line; the API layer parses them into the JSON arrays stored on the
 * card (see buildContactCardPayload in the admin page + API routes).
 */
export const contactCardSchema = z.object({
  name: requiredText("Team member name", 80),
  role: optionalText("Role", 80),
  organization: optionalText("Organization", 120),
  organizationUrl: z
    .string()
    .refine((v) => !v.trim() || normalizeWebsite(v) !== null, "Please enter a valid website, e.g. https://example.com"),
  // One "Role|Organization|Website" line per extra entry (see lib/affiliations.ts).
  affiliationsRaw: optionalText("Roles & organizations", 6000),
  bio: optionalText("Bio", 1000),
  avatar: optionalUrlField,
  phonesRaw: optionalText("Phones", 2000),
  emailsRaw: optionalText("Emails", 2000),
  officeAddress: optionalText("Office address", 900),
  websiteUrl: optionalUrlField,
  socialLinksRaw: optionalText("Social links", 2000),
  cardLogoUrl: optionalUrlField,
  qrCenterIconUrl: optionalUrlField,
  // QR colours / icon shape + size as JSON text, "" = default (see lib/qr-style.ts).
  qrStyleRaw: optionalText("QR style", 600),
  // Renamed headings of the public card's sections ("" = keep the default heading).
  titleRoles: optionalText("Section title", SECTION_TITLE_MAX),
  titlePhone: optionalText("Section title", SECTION_TITLE_MAX),
  titleEmail: optionalText("Section title", SECTION_TITLE_MAX),
  titleOffice: optionalText("Section title", SECTION_TITLE_MAX),
  cardBrandColor: optionalHexColorField("Brand color"),
  footerTextLine1: optionalText("Footer text line 1", 120),
  footerTextLine2: optionalText("Footer text line 2", 120),
});

export type ContactCardFormValues = z.infer<typeof contactCardSchema>;
