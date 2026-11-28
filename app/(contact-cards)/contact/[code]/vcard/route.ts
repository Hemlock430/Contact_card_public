import { db } from "@/lib/db";
import { buildVCard, vcardFileName } from "@/lib/vcard";

/**
 * GET /contact/<code>/vcard?sharer_id=<sharerId>
 *
 * Serves the card's vCard 3.0 (.vcf) as a real URL. The public card's
 * "Save to Contact" button links here — navigating to a text/vcard URL is
 * what opens the phone's native "add to contacts" sheet/tab:
 *   • iOS Safari: contact preview with "Create New Contact / Add to Existing".
 *   • Android Chrome: downloads the .vcf and offers "Open with Contacts".
 *   • Desktop: offers to import into the local address book.
 *
 * The sharer_id secret must match the card (same two-layer check as the
 * public card page) — without it the route returns 404 and reveals nothing.
 *
 * Headers: inline disposition (iOS opens the contact sheet directly;
 * browsers that cannot render text/vcard download it automatically).
 */
export const dynamic = "force-dynamic";

function notFound() {
  return new Response("Contact card not found.", {
    status: 404,
    headers: { "Content-Type": "text/plain" },
  });
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  const { code } = await params;
  const sharerId = new URL(req.url).searchParams.get("sharer_id") || "";

  if (!code || !sharerId) {
    return notFound();
  }

  const fullCard = await db.contactCard.findUnique({ where: { code } }).catch(() => null);
  // Drafts are admin-only: their vCard 404s like an unknown code.
  if (!fullCard || fullCard.isDraft || fullCard.sharerId !== sharerId) {
    return notFound();
  }

  let body: string;
  try {
    body = await buildVCard(fullCard);
  } catch (err) {
    console.error("[vcard] build failed:", err);
    return new Response("Service unavailable.", { status: 500 });
  }

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": `inline; filename="${vcardFileName(fullCard.name)}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
