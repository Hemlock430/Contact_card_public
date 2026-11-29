import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiAdmin } from "@/lib/api-auth";
import { generateContactCardQrSvg, renderQrPng } from "@/lib/contact-card-qr";

/**
 * GET /api/admin/contact-cards/[id]/qr
 *
 * Returns the QR code for this Contact Card as a download, in the card's saved
 * QR style (colors, centre icon shape + size):
 *   • default                  → SVG (vector, with the centre icon as real shapes)
 *   • ?format=png&size=1024    → the same QR as a PNG picture (size 128–2048 px)
 * The QR is regenerated on every request from the card's code + sharerId, so it
 * always encodes the current public URL.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { error } = await apiAdmin(req);
  if (error) return error;
  try {
    const { id } = await params;
    const query = new URL(req.url).searchParams;
    const wantsPng = query.get("format") === "png";
    const size = Number(query.get("size")) || 1024;

    const card = await db.contactCard.findUnique({
      where: { id },
      select: { code: true, sharerId: true, name: true, qrCenterIconUrl: true, qrStyle: true },
    });
    if (!card) {
      return NextResponse.json({ ok: false, error: "Contact card not found" }, { status: 404 });
    }

    const svg = await generateContactCardQrSvg({
      code: card.code,
      sharerId: card.sharerId,
      teamName: card.name,
      qrCenterIconUrl: card.qrCenterIconUrl,
      style: card.qrStyle,
    });

    if (wantsPng) {
      const png = await renderQrPng(svg, size);
      return new NextResponse(new Uint8Array(png), {
        status: 200,
        headers: {
          "Content-Type": "image/png",
          "Content-Disposition": `attachment; filename="contact-card-${card.code}.png"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return new NextResponse(svg, {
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
