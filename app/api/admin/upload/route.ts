import { NextResponse } from "next/server";
import { apiAdmin } from "@/lib/api-auth";
import { randomBytes } from "crypto";
import { existsSync, mkdirSync } from "fs";
import { writeFile } from "fs/promises";
import path from "path";
import sharp from "sharp";

/**
 * POST /api/admin/upload   (multipart/form-data, field: "file")
 *
 * Minimal image upload endpoint for contact-card images (team photo,
 * card logo, QR center icon). Auth-protected (session + CSRF origin check).
 *
 * • Accepts PNG / JPEG / WebP up to 8 MB.
 * • Resizes to max 1200×1200 with sharp (keeps transparency for PNG logos).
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
    const file = form.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json({ ok: false, error: "No file provided" }, { status: 400 });
    }
    if (file.size > 8 * 1024 * 1024) {
      return NextResponse.json({ ok: false, error: "File is too large (max 8 MB)" }, { status: 400 });
    }

    const mime = file.type || "";
    if (!["image/png", "image/jpeg", "image/webp"].includes(mime)) {
      return NextResponse.json({ ok: false, error: "Only PNG, JPEG, or WebP images are allowed" }, { status: 400 });
    }

    // Verify the bytes really are an image (don't trust the client MIME).
    const inputBuffer = Buffer.from(await file.arrayBuffer());
    try {
      const meta = await sharp(inputBuffer, { failOn: "error" }).metadata();
      if (!meta.width || !meta.height) throw new Error("not an image");
    } catch {
      return NextResponse.json({ ok: false, error: "The file is not a valid image" }, { status: 400 });
    }

    // Normalize: auto-rotate from EXIF, cap at 1200×1200.
    const pipeline = sharp(inputBuffer, { failOn: "error" }).rotate().resize({
      width: 1200,
      height: 1200,
      fit: "inside",
      withoutEnlargement: true,
    });

    let outBuffer: Buffer;
    let ext: string;
    if (mime === "image/png") {
      outBuffer = await pipeline.png().toBuffer();
      ext = "png";
    } else if (mime === "image/webp") {
      outBuffer = await pipeline.webp({ quality: 90 }).toBuffer();
      ext = "webp";
    } else {
      outBuffer = await pipeline.jpeg({ quality: 88 }).toBuffer();
      ext = "jpg";
    }

    const uploadsDir = path.join(process.cwd(), "storage", "uploads");
    if (!existsSync(uploadsDir)) mkdirSync(uploadsDir, { recursive: true });

    const fileName = `${Date.now()}-${randomBytes(4).toString("hex")}.${ext}`;
    await writeFile(path.join(uploadsDir, fileName), outBuffer);

    return NextResponse.json({ ok: true, url: `/uploads/${fileName}` });
  } catch (err) {
    console.error("[upload]", err);
    return NextResponse.json({ ok: false, error: "Upload failed" }, { status: 500 });
  }
}
