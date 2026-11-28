import { randomBytes } from "crypto";
import { existsSync } from "fs";
import path from "path";
import sharp from "sharp";
import { db } from "@/lib/db";

/**
 * Shared server-side save for admin image uploads.
 *
 * Used by BOTH upload endpoints so their rules can never drift apart:
 *   • POST /api/admin/images        — the Images library (admin UI)
 *   • POST /api/admin/upload        — legacy direct-upload endpoint (kept
 *                                     for API compatibility)
 *
 * Rules:
 *   • JPEG and PNG only — the declared client MIME must be image/png or
 *     image/jpeg, and sharp must confirm the real container format matches
 *     (a WebP renamed .jpg or an SVG renamed .png is rejected).
 *   • Max 8 MB.
 *   • Normalized with sharp: auto-rotate from EXIF, capped at 1200×1200
 *     (keeps transparency for PNG logos), which also strips EXIF/GPS data.
 *   • Keeps the original file name (URL-safe; numbered if already taken).
 *   • Stored in the database (UploadedImage) so uploads survive redeploys.
 *     (Older versions wrote to <project>/storage/uploads/ — OUTSIDE public/, because
 *     Next.js only serves files that existed in public/ at build time;
 *     runtime-uploaded files are served by the /uploads/[...path] route
 *     handler instead. Returns the public path /uploads/<name>.
 *   • One flat pool, no folders: every image lives next to the others and
 *     is linked by URL — the same file can be used by many cards.
 */

export const IMAGE_UPLOAD_MAX_BYTES = 8 * 1024 * 1024;

export type SavedImage = { name: string; url: string; size: number };

export type SaveImageResult =
  | { ok: true; image: SavedImage }
  | { ok: false; error: string; status: number };

export function uploadsDir(): string {
  return path.join(process.cwd(), "storage", "uploads");
}

/** File-name whitelist shared with the /uploads/[...path] serving route. */
export const IMAGE_NAME_PATTERN = /^[A-Za-z0-9._-]+$/;

export async function saveUploadedImage(file: unknown): Promise<SaveImageResult> {
  if (!(file instanceof File)) {
    return { ok: false, error: "No file provided", status: 400 };
  }
  if (file.size > IMAGE_UPLOAD_MAX_BYTES) {
    return { ok: false, error: "File is too large (max 8 MB)", status: 400 };
  }

  const mime = (file.type || "").toLowerCase();
  if (mime !== "image/png" && mime !== "image/jpeg") {
    return { ok: false, error: "Only JPEG and PNG images are allowed", status: 400 };
  }

  // Verify the bytes really are an image (don't trust the client MIME).
  const inputBuffer = Buffer.from(await file.arrayBuffer());
  let format: string;
  try {
    const meta = await sharp(inputBuffer, { failOn: "error" }).metadata();
    if (!meta.width || !meta.height || !meta.format) throw new Error("not an image");
    format = meta.format;
  } catch {
    return { ok: false, error: "The file is not a valid image", status: 400 };
  }

  // The real container must be JPEG/PNG AND match the declared type —
  // rejects content spoofed with a misleading file extension.
  if ((mime === "image/png" && format !== "png") || (mime === "image/jpeg" && format !== "jpeg")) {
    return { ok: false, error: "Only JPEG and PNG images are allowed", status: 400 };
  }

  // Normalize: auto-rotate from EXIF, cap at 1200×1200.
  const pipeline = sharp(inputBuffer, { failOn: "error" }).rotate().resize({
    width: 1200,
    height: 1200,
    fit: "inside",
    withoutEnlargement: true,
  });
  const isPng = format === "png";
  const outBuffer = isPng ? await pipeline.png().toBuffer() : await pipeline.jpeg({ quality: 88 }).toBuffer();

  // Keep the file's own name from the admin's computer (made URL-safe: spaces
  // become dashes, odd characters are dropped). Never overwrite an existing
  // image — a taken name gets "-2", "-3", … A name with no usable characters
  // (e.g. only non-Latin letters) falls back to a unique number.
  const originalName = file.name || "";
  const originalExt = path.extname(originalName).toLowerCase();
  const stem = originalExt ? originalName.slice(0, -originalExt.length) : originalName;
  const ext = isPng ? ".png" : originalExt === ".jpeg" ? ".jpeg" : ".jpg";
  const base = makeSafeImageBaseName(stem, "") || `${Date.now()}-${randomBytes(4).toString("hex")}`;

  // The image is stored in the database (table UploadedImage), not in a folder:
  // hosting that rebuilds the app folder on every deploy would delete files.
  const legacyTaken = (candidate: string) =>
    existsSync(path.join(uploadsDir(), candidate)) ||
    existsSync(path.join(process.cwd(), "public", "uploads", candidate));

  let name = "";
  for (let n = 1; n <= 500; n++) {
    const candidate = n === 1 ? `${base}${ext}` : `${base}-${n}${ext}`;
    if (legacyTaken(candidate)) continue;
    try {
      await db.uploadedImage.create({
        data: {
          name: candidate,
          contentType: isPng ? "image/png" : "image/jpeg",
          size: outBuffer.length,
          data: new Uint8Array(outBuffer),
        },
      });
      name = candidate;
      break;
    } catch (err) {
      // P2002 = that name is already used in the database: try the next number.
      if ((err as { code?: string }).code !== "P2002") throw err;
    }
  }
  if (!name) {
    return { ok: false, error: "Could not choose a free file name. Please rename the file and try again.", status: 409 };
  }

  return { ok: true, image: { name, url: `/uploads/${name}`, size: outBuffer.length } };
}

/** Turns what the admin typed into a safe file base name (no extension). Empty string = unusable. */
export function makeSafeImageBaseName(input: string, ext: string): string {
  let base = input.trim();
  // Ignore a typed extension that matches the file's own one.
  if (ext && base.toLowerCase().endsWith(ext)) base = base.slice(0, -ext.length);
  base = base
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, "-")
    .replace(/[^A-Za-z0-9._-]/g, "")
    .replace(/\.{2,}/g, ".")
    .replace(/^[.\-_]+/, "")
    .replace(/[.]+$/, "");
  return base.slice(0, 80);
}
