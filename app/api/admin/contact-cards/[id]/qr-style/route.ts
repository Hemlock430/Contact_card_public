import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiAdmin } from "@/lib/api-auth";
import { cleanUrl } from "@/lib/contact-card-fields";
import { normalizeQrStyle } from "@/lib/qr-style";
import { readJsonObject, INVALID_JSON_BODY } from "@/lib/api-body";

/**
 * PUT /api/admin/contact-cards/[id]/qr-style
 *
 * Saves ONLY the card's QR code settings, from the QR window on the cards page.
 * Nothing else on the card is touched (the full card editor and this window
 * never overwrite each other's fields). Body (JSON):
 *   qrStyleRaw?        the QR style as JSON text ("" = back to the default look)
 *   qrCenterIconUrl?   the centre icon image ("" = use the global logo)
 * A field that is not sent is left as it is. Auth-protected (session + CSRF origin check).
 */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { error } = await apiAdmin(req);
  if (error) return error;
  try {
    const { id } = await params;
    const b = await readJsonObject(req);
    if (!b) return NextResponse.json(INVALID_JSON_BODY, { status: 400 });

    const data: { qrStyle?: string | null; qrCenterIconUrl?: string | null } = {};
    if ("qrStyleRaw" in b) {
      // Anything that would not scan reliably is turned back into the default look (lib/qr-style.ts).
      data.qrStyle = normalizeQrStyle(b.qrStyleRaw);
    }
    if ("qrCenterIconUrl" in b) {
      const wanted = typeof b.qrCenterIconUrl === "string" ? b.qrCenterIconUrl.trim() : "";
      const url = cleanUrl(wanted, 400);
      if (wanted && !url) {
        return NextResponse.json(
          { ok: false, error: "The center icon must be an image from the library or an https:// link." },
          { status: 400 }
        );
      }
      data.qrCenterIconUrl = url;
    }
    if (Object.keys(data).length === 0) {
      return NextResponse.json({ ok: false, error: "Nothing to save." }, { status: 400 });
    }

    const updated = await db.contactCard.updateMany({ where: { id }, data });
    if (updated.count === 0) {
      return NextResponse.json({ ok: false, error: "Contact card not found" }, { status: 404 });
    }
    const card = await db.contactCard.findUnique({
      where: { id },
      select: { id: true, qrStyle: true, qrCenterIconUrl: true },
    });
    return NextResponse.json({ ok: true, card });
  } catch (err) {
    console.error("[contact-cards qr-style PUT]", err);
    return NextResponse.json({ ok: false, error: "Could not save the QR code" }, { status: 500 });
  }
}
