import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiAdmin } from "@/lib/api-auth";
import { randomBytes } from "crypto";
import { buildCardData } from "@/lib/contact-card-fields";
import { generateCardCode } from "@/lib/contact-card-code";
import { readJsonObject, INVALID_JSON_BODY } from "@/lib/api-body";

/**
 * GET /api/admin/contact-cards
 * Lists all contact cards (self-contained rows — no Team join needed).
 *
 * POST /api/admin/contact-cards
 * Body: the full card payload (name, role, phones, emails, branding, ...).
 * The team member's name is FREE TEXT typed by the admin — there is no
 * Team dropdown anymore. Auto-generates:
 *   - code:     `<name-slug>_<8-char-hex>` for /contact/{code}
 *   - sharerId: 12-char hex required as ?sharer_id=...
 */
export async function GET() {
  const { error } = await apiAdmin(); if (error) return error;
  try {
    const cards = await db.contactCard.findMany({
      orderBy: { createdAt: "desc" },
    });
    return NextResponse.json({ ok: true, cards });
  } catch (__e) {
    return NextResponse.json({ ok: false, error: "Failed to load contact cards" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const { error } = await apiAdmin(req); if (error) return error;
  try {
    const b = await readJsonObject(req);
    if (!b) {
      return NextResponse.json(INVALID_JSON_BODY, { status: 400 });
    }
    const data = buildCardData(b);

    // Drafts are work-in-progress saves — the name (and everything else)
    // may still be empty. Only finished cards require the name.
    const isDraft = b.isDraft === true;

    if (!data.name && !isDraft) {
      return NextResponse.json({ ok: false, error: "Team member name is required" }, { status: 400 });
    }

    // Generate a SHORT URL-safe code: <name-slug>_<8-char-hex>.
    // 8 hex chars = 4.3 billion combinations; the sharer_id is the second
    // secret — combined, guessing a card URL is ~10^20 attempts.
    // generateCardCode() also keeps the 8-char suffix unique, because the
    // /c/<code> and /q/<name>/<code> QR redirects look cards up by it.
    const firstName = data.name.split(/\s+/)[0] || "";
    const cleanedName = firstName.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12);
    const shortSlug = cleanedName.length >= 3 ? cleanedName : "vc";
    const finalCode = await generateCardCode(shortSlug);
    let finalSharerId = randomBytes(6).toString("hex");
    while (await db.contactCard.findUnique({ where: { sharerId: finalSharerId } })) {
      finalSharerId = randomBytes(6).toString("hex");
    }

    const card = await db.contactCard.create({
      data: {
        ...data,
        isDraft,
        code: finalCode,
        sharerId: finalSharerId,
      },
    });

    return NextResponse.json({ ok: true, card });
  } catch (__e) {
    console.error("[contact-cards POST]", __e);
    return NextResponse.json({ ok: false, error: "Failed to create contact card" }, { status: 500 });
  }
}
