import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiAdmin } from "@/lib/api-auth";
import { checkOrigin } from "@/lib/csrf";
import { readJsonObject, INVALID_JSON_BODY } from "@/lib/api-body";

/**
 * GET / PUT / DELETE /api/admin/contact-cards/default
 *
 * The "default card template" — a snapshot of the admin's standard card
 * content (branding, phones, emails, socials, footer, ...) stored as the
 * exact form values used by the editor. "Save as default" PUTs the current
 * form; opening "New Contact Card" prefills from it; DELETE clears it.
 *
 * `name` is deliberately NOT stored: every card belongs to a different
 * person, so new cards always start with an empty name.
 */

// Whitelist of stored keys = every editor field except `name`.
const TEMPLATE_KEYS = [
  "role",
  "organization",
  "organizationUrl",
  "affiliationsRaw",
  "bio",
  "avatar",
  "phonesRaw",
  "emailsRaw",
  "officeAddress",
  "websiteUrl",
  "socialLinksRaw",
  "cardLogoUrl",
  "qrCenterIconUrl",
  "qrStyleRaw",
  "titleRoles",
  "titlePhone",
  "titleEmail",
  "titleOffice",
  "cardBrandColor",
  "footerTextLine1",
  "footerTextLine2",
] as const;

type TemplateValues = Partial<Record<(typeof TEMPLATE_KEYS)[number], string>>;

function pickTemplateFields(body: unknown): TemplateValues | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const src = body as Record<string, unknown>;
  const out: TemplateValues = {};
  let kept = 0;
  for (const key of TEMPLATE_KEYS) {
    const v = src[key];
    if (v !== undefined && v !== null && typeof v === "string") {
      // Bound storage: the editor caps each field via zod, but this route
      // accepts raw getValues() — enforce a hard ceiling here too.
      // (the roles & organizations list can hold up to 8 entries, so it gets a bigger ceiling)
      out[key] = v.slice(0, key === "affiliationsRaw" ? 6000 : 2000);
      kept++;
    }
  }
  return kept > 0 ? out : null;
}

async function getSettings() {
  return db.siteSettings.findUnique({ where: { id: "default" } });
}

export async function GET() {
  const { error } = await apiAdmin();
  if (error) return error;
  try {
    const settings = await getSettings();
    let template: TemplateValues | null = null;
    if (settings?.defaultCard) {
      try {
        const parsed = JSON.parse(settings.defaultCard);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          template = parsed as TemplateValues;
        }
      } catch {
        // Corrupted row — treat as no default rather than 500ing the panel.
        template = null;
      }
    }
    return NextResponse.json({ ok: true, default: template });
  } catch (err) {
    console.error("[contact-cards default GET]", err);
    return NextResponse.json({ ok: false, error: "Failed to load the default card template" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const originError = checkOrigin(req);
  if (originError) return originError;
  const { error } = await apiAdmin(req);
  if (error) return error;
  try {
    const body = await readJsonObject(req);
    if (!body) {
      return NextResponse.json(INVALID_JSON_BODY, { status: 400 });
    }
    const template = pickTemplateFields(body);
    if (!template) {
      return NextResponse.json(
        { ok: false, error: "Nothing to save — fill in some card content first." },
        { status: 400 }
      );
    }

    await db.siteSettings.upsert({
      where: { id: "default" },
      update: { defaultCard: JSON.stringify(template) },
      create: { id: "default", defaultCard: JSON.stringify(template) },
    });

    return NextResponse.json({ ok: true, default: template });
  } catch (err) {
    console.error("[contact-cards default PUT]", err);
    return NextResponse.json({ ok: false, error: "Failed to save the default card template" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const originError = checkOrigin(req);
  if (originError) return originError;
  const { error } = await apiAdmin(req);
  if (error) return error;
  try {
    await db.siteSettings.updateMany({ where: { id: "default" }, data: { defaultCard: null } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[contact-cards default DELETE]", err);
    return NextResponse.json({ ok: false, error: "Failed to remove the default card template" }, { status: 500 });
  }
}
