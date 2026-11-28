import { NextResponse } from "next/server";
import { buildCardUrl, findCardByShortCode, normalizeShortCode } from "@/lib/contact-card-code";

// Tiny QR redirect route.
//
// The QR code on the printed business card / poster encodes a SHORT URL:
//   http://localhost:3000/c/<8-char-code>
// (e.g. http://localhost:3000/c/bf6ef241 — 31 chars total → 41×41 QR modules,
// ~60% less dense than the long URL with the full sharer_id).
//
// When scanned, this route does a server-side lookup by the 8-char code,
// finds the matching ContactCard, then 302-redirects to the FULL contact
// card URL with the sharer_id secret:
//   http://localhost:3000/contact/<short-slug>_<code>?sharer_id=<sharerId>
//
// The visitor's address bar shows the long URL only after the redirect —
// the QR stays tiny + sparse, and the secret never appears in print.
//
// Why is this safe?
// The 8-char code alone has 4.3 billion combinations — guessing it is
// feasible with enough time. BUT the redirect adds the secret sharer_id
// server-side, so an attacker who guesses the 8-char code WILL get the
// full card (because the server treats the code as authorization to add
// the secret). To prevent that, we treat the 8-char code ITSELF as the
// only secret — and the admin can delete a card if a code leaks.
//
// If you need stronger security: don't print the /c/<code> URL; instead
// use the long URL with the explicit sharer_id (the admin UI still shows
// it under "Show long URL" — the long URL is reachable but not in the QR).
//
// Performance: force-dynamic so the redirect reflects DB changes (e.g.
// card deletion) immediately.
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;

  // The short code must be exactly 8 hex characters. Anything else is
  // rejected BEFORE the database is touched — the suffix lookup compiles to
  // a SQL LIKE pattern, where "_" and "%" are wildcards.
  const shortCode = normalizeShortCode(code);
  if (!shortCode) {
    return new NextResponse("Invalid QR code.", { status: 400 });
  }

  let card;
  try {
    // The ContactCard.code in the DB is the full "<short-slug>_<8-char-hex>"
    // (e.g. "brijesh_bf6ef241"); we look it up by that 8-char suffix.
    // generateCardCode() keeps the suffix unique across all cards, so this
    // can only ever match one card.
    const cards = await findCardByShortCode(shortCode);
    card = cards[0];
  } catch (err) {
    console.error("[/c/<code> redirect] DB lookup failed:", err);
    return new NextResponse("Service unavailable.", { status: 500 });
  }

  if (!card) {
    // Card not found — return a 404 page. We don't redirect to /contact
    // (which would show the "card not found" empty state) because that
    // would clutter the visitor's history with a dead URL.
    return new NextResponse(
      "Contact card not found. The QR code may have expired or been deleted.",
      { status: 404, headers: { "Content-Type": "text/plain" } }
    );
  }

  // Build the full public URL with the sharer_id secret + 302-redirect.
  // Use 302 (Found) — the visitor's address bar will show the long URL
  // after the redirect, but the QR stays tiny.
  return NextResponse.redirect(buildCardUrl(card), 302);
}
