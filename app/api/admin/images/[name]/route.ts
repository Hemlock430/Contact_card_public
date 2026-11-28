import { NextResponse } from "next/server";
import { apiAdmin } from "@/lib/api-auth";
import { unlink } from "fs/promises";
import { statSync } from "fs";
import path from "path";
import { IMAGE_NAME_PATTERN, uploadsDir } from "@/lib/image-upload";

/**
 * DELETE /api/admin/images/<name> — permanently removes one image.
 *
 * The file is deleted from the server's storage/uploads directory for real.
 * Images are referenced by URL (not copied per card), so every card that
 * still points at this file will show a broken image afterwards — that is
 * the intended behaviour of a direct delete.
 * Auth-protected (session + CSRF origin check).
 */

const DELETABLE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp"]);

export async function DELETE(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { error } = await apiAdmin(req); if (error) return error;
  try {
    const { name } = await params;

    // Flat, safe file names only — same rule as the /uploads/[...path]
    // serving route: no slashes, no "..", no hidden files.
    const ext = path.extname(name).toLowerCase();
    if (!IMAGE_NAME_PATTERN.test(name) || name.startsWith(".") || !DELETABLE_EXTENSIONS.has(ext)) {
      return NextResponse.json({ ok: false, error: "Not an uploaded image" }, { status: 400 });
    }

    const target = path.join(uploadsDir(), name);
    if (path.basename(target) !== name) {
      return NextResponse.json({ ok: false, error: "Not an uploaded image" }, { status: 400 });
    }

    // throwIfNoEntry: false → statSync returns undefined instead of throwing,
    // so a missing file is a clean 404.
    const stat = statSync(target, { throwIfNoEntry: false });
    if (!stat || !stat.isFile()) {
      return NextResponse.json({ ok: false, error: "Image not found" }, { status: 404 });
    }

    await unlink(target);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[images:delete]", err);
    return NextResponse.json({ ok: false, error: "Could not delete the image" }, { status: 500 });
  }
}
