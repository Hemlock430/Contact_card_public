import { NextResponse } from "next/server";
import { buildCardUrl, findCardByShortCode, normalizeShortCode } from "@/lib/contact-card-code";

// Short QR redirect route.
//
// URL: http://localhost:3000/q/<team-first-name>/<8-char-code>
// e.g.  http://localhost:3000/q/brijesh/691f5715
//
// [code] = the team first name (cosmetic, makes URL human-readable)
// [subcode] = the 8-char hex (the actual lookup key)
//
// When scanned, this route looks up the ContactCard by the 8-char subcode
// suffix, then 302-redirects to the FULL contact card URL:
//   http://localhost:3000/contact/<full-code>?sharer_id=<sharerId>

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ code: string; subcode: string }> }
) {
  const { subcode } = await params;

  // Exactly 8 hex characters, checked before the (LIKE-based) suffix lookup.
  const shortCode = normalizeShortCode(subcode);
  if (!shortCode) {
    return new NextResponse("Invalid QR code.", { status: 400 });
  }

  let card;
  try {
    const cards = await findCardByShortCode(shortCode);
    card = cards[0];
  } catch (err) {
    console.error("[/q/<code>/<subcode> redirect] DB lookup failed:", err);
    return new NextResponse("Service unavailable.", { status: 500 });
  }

  if (!card) {
    // Card not found — send the visitor to the designed "card not found" page
    // (a plain-text 404 looks broken to someone who just scanned a QR code).
    const site = (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin).replace(/\/+$/, "");
    return NextResponse.redirect(`${site}/card-not-found`, 302);
  }

  return NextResponse.redirect(buildCardUrl(card), 302);
}
