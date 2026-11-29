import { NextResponse } from "next/server";
import { apiAdmin } from "@/lib/api-auth";
import { saveUploadedImage } from "@/lib/image-upload";

/**
 * POST /api/admin/upload   (multipart/form-data, field: "file")
 *
 * Legacy direct-upload endpoint for contact-card images (team photo,
 * card logo, QR center icon). Auth-protected (session + CSRF origin check).
 *
 * Kept for API compatibility — the admin UI now adds images through the
 * Images library (POST /api/admin/images, picker in UploadField), so every
 * uploaded file lands in the same pool and can be reused by link. The
 * validation/normalization rules are shared with that endpoint via
 * lib/image-upload.ts:
 *
 * • Accepts JPEG / PNG (up to 8 MB) and SVG (up to 2 MB, checked and stored as vector).
 * • Resizes JPEG/PNG to max 1200×1200 with sharp (keeps transparency for PNG logos).
 * • Strips EXIF/GPS metadata.
 * • Writes to <project>/storage/uploads/ — OUTSIDE public/, because Next.js
 *   only serves files that existed in public/ at build time; runtime-uploaded
 *   files are served by the /uploads/[...path] route handler instead.
 *   Returns the public path /uploads/<name> either way.
 */
export async function POST(req: Request) {
  const { error } = await apiAdmin(req); if (error) return error;
  try {
    const form = await req.formData();
    const result = await saveUploadedImage(form.get("file"));
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
    }
    return NextResponse.json({ ok: true, url: result.image.url });
  } catch (err) {
    console.error("[upload]", err);
    return NextResponse.json({ ok: false, error: "Upload failed" }, { status: 500 });
  }
}
