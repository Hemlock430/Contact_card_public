import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiAdmin } from "@/lib/api-auth";
import { buildCardData } from "@/lib/contact-card-fields";
import { readJsonObject, INVALID_JSON_BODY } from "@/lib/api-body";

/**
 * PUT    /api/admin/contact-cards/[id]
 *        Updates every editable card field. `code` / `sharerId` are NOT
 *        editable — the public URL (and therefore the QR code) stays stable
 *        while content changes.
 *
 *        `isDraft` is optional in the body:
 *          - isDraft: true   → save as draft (a name is not required yet)
 *          - isDraft: false  → publish the card (a name IS required; the
 *            public URL + QR become live)
 *          - omitted         → keep the current draft/published state
 * DELETE /api/admin/contact-cards/[id]
 *        Deletes the card; the public URL + QR stop working immediately.
 */
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { error } = await apiAdmin(req); if (error) return error;
  try {
    const { id } = await params;
    const b = await readJsonObject(req);
    if (!b) {
      return NextResponse.json(INVALID_JSON_BODY, { status: 400 });
    }

    // Explicit isDraft in the body drives the draft/published transition;
    // omitting it keeps the current state (normal "Save Changes").
    const nextIsDraft = typeof b.isDraft === "boolean" ? b.isDraft : null;

    const existing = await db.contactCard.findUnique({
      where: { id },
      select: { id: true, name: true, isDraft: true },
    });
    if (!existing) {
      return NextResponse.json({ ok: false, error: "Contact card not found" }, { status: 404 });
    }

    // A body that carries ONLY isDraft is a pure state transition (e.g.
    // "Publish" from the Drafts panel) — keep the stored content, flip the
    // flag. Publishing still requires a name: the public card page, vCard
    // and short URLs all render it.
    if (nextIsDraft !== null && Object.keys(b).length === 1) {
      if (nextIsDraft === false && !existing.name) {
        return NextResponse.json(
          { ok: false, error: "Add the team member name before publishing" },
          { status: 400 }
        );
      }
      const card = await db.contactCard.update({ where: { id }, data: { isDraft: nextIsDraft } });
      return NextResponse.json({ ok: true, card });
    }

    const data = buildCardData(b);

    // Finished (published) cards require a name; drafts may be empty.
    if (!data.name && nextIsDraft !== true) {
      return NextResponse.json({ ok: false, error: "Team member name is required" }, { status: 400 });
    }

    const card = await db.contactCard.update({
      where: { id },
      data: nextIsDraft === null ? data : { ...data, isDraft: nextIsDraft },
    });
    return NextResponse.json({ ok: true, card });
  } catch (__e) {
    console.error("[contact-cards PUT]", __e);
    return NextResponse.json({ ok: false, error: "Failed to update contact card" }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { error } = await apiAdmin(req); if (error) return error;
  try {
    const { id } = await params;
    // delete() throws Prisma's P2025 ("record not found") for an unknown id —
    // that is a 404 for the caller, not a server error.
    const deleted = await db.contactCard.deleteMany({ where: { id } });
    if (deleted.count === 0) {
      return NextResponse.json({ ok: false, error: "Contact card not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (__e) {
    return NextResponse.json({ ok: false, error: "Failed to delete contact card" }, { status: 500 });
  }
}
