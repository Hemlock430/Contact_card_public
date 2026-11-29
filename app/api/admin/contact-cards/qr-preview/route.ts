import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiAdmin } from "@/lib/api-auth";
import { generateContactCardQrSvg, renderQrPng } from "@/lib/contact-card-qr";
import { readJsonObject, INVALID_JSON_BODY } from "@/lib/api-body";

/**
 * POST /api/admin/contact-cards/qr-preview
 *
 * Draws the QR code for the card editor's live preview WITHOUT saving anything,
 * so the picture the admin sees (and downloads) is exactly what the saved card
 * will produce. Body (JSON):
 *   cardId?           the card being edited — its real code + secret are encoded,
 *                     so the preview is the real QR. Omitted for a card not saved yet:
 *                     a sample QR is drawn instead (it does not open any card).
 *   name?             the name typed in the form (new cards only; used in the short link)
 *   qrCenterIconUrl?  the centre icon currently chosen in the form
 *   qrStyleRaw?       the QR style currently chosen in the form (JSON text)
 *   format?           "png" (default) or "svg"
 *   size?             PNG size in pixels, 128–2048 (default 640)
 * Auth-protected (session + CSRF origin check).
 */
export async function POST(req: Request) {
  const { error } = await apiAdmin(req);
  if (error) return error;
  try {
    const b = await readJsonObject(req);
    if (!b) return NextResponse.json(INVALID_JSON_BODY, { status: 400 });

    const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
    const format = b.format === "svg" ? "svg" : "png";
    const size = Number(b.size) || 640;

    let code = "sample_a1b2c3d4";
    let sharerId = "000000000000";
    let teamName = str(b.name, 80);
    const cardId = str(b.cardId, 100);
    if (cardId) {
      const card = await db.contactCard.findUnique({
        where: { id: cardId },
        select: { code: true, sharerId: true, name: true },
      });
      if (!card) return NextResponse.json({ ok: false, error: "Contact card not found" }, { status: 404 });
      code = card.code;
      sharerId = card.sharerId;
      teamName = card.name;
    }

    const svg = await generateContactCardQrSvg({
      code,
      sharerId,
      teamName,
      qrCenterIconUrl: str(b.qrCenterIconUrl, 400) || null,
      style: typeof b.qrStyleRaw === "string" ? b.qrStyleRaw.slice(0, 600) : null,
    });

    if (format === "svg") {
      return new NextResponse(svg, {
        status: 200,
        headers: { "Content-Type": "image/svg+xml", "Cache-Control": "no-store" },
      });
    }
    const png = await renderQrPng(svg, size);
    return new NextResponse(new Uint8Array(png), {
      status: 200,
      headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
    });
  } catch (err) {
    console.error("[contact-cards qr-preview]", err);
    return NextResponse.json({ ok: false, error: "Could not draw the QR preview" }, { status: 500 });
  }
}
