import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiAdmin } from "@/lib/api-auth";
import { generateContactCardQrSvg } from "@/lib/contact-card-qr";

/**
 * GET /api/admin/contact-cards/[id]/qr
 *
 * Returns the QR code for this Contact Card as a downloadable SVG with a
 * circular center logo overlay. The QR is regenerated on every request from
 * the card's code + sharerId, so it always encodes the current public URL.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { error } = await apiAdmin(req);
  if (error) return error;
  try {
    const { id } = await params;

    const card = await db.contactCard.findUnique({
      where: { id },
      select: { code: true, sharerId: true, name: true, qrCenterIconUrl: true },
    });
    if (!card) {
      return NextResponse.json({ ok: false, error: "Contact card not found" }, { status: 404 });
    }

    const finalSvg = await generateContactCardQrSvg({
      code: card.code,
      sharerId: card.sharerId,
      teamName: card.name,
      qrCenterIconUrl: card.qrCenterIconUrl,
    });

    return new NextResponse(finalSvg, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml",
        "Content-Disposition": `attachment; filename="contact-card-${card.code}.svg"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[contact-cards qr]", err);
    return NextResponse.json({ ok: false, error: "Failed to generate QR code" }, { status: 500 });
  }
}
