import { NextResponse } from "next/server";
import { apiAdmin } from "@/lib/api-auth";
import { existsSync, readdirSync, statSync } from "fs";
import path from "path";
import { saveUploadedImage, uploadsDir } from "@/lib/image-upload";

/**
 * /api/admin/images — the Images library (the restored media library).
 *
 * GET   — lists every image in the pool. There are no folders: one flat
 *         directory (storage/uploads), newest first. Legacy .webp files that
 *         were uploaded before the JPEG/PNG-only rule still show up so they
 *         can be picked and deleted, but new uploads are JPEG/PNG only.
 * POST  — adds a new image (multipart/form-data, field: "file").
 *         Auth-protected (session + CSRF origin check).
 *
 * Deleting lives in /api/admin/images/[name]/route.ts.
 */

export const dynamic = "force-dynamic";

const LISTED_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const CONTENT_TYPE_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

export async function GET() {
  const { error } = await apiAdmin(); if (error) return error;
  try {
    const dir = uploadsDir();
    const names = existsSync(dir) ? readdirSync(dir) : [];
    const images = names
      .filter((n) => LISTED_EXTENSIONS.has(path.extname(n).toLowerCase()))
      .flatMap((n) => {
        const full = path.join(dir, n);
        try {
          const stat = statSync(full);
          if (!stat.isFile()) return [];
          const ext = path.extname(n).toLowerCase();
          return [{
            name: n,
            url: `/uploads/${n}`,
            size: stat.size,
            contentType: CONTENT_TYPE_BY_EXT[ext],
            modified: stat.mtime.toISOString(),
          }];
        } catch {
          return []; // vanished between readdir and stat — skip it
        }
      })
      .sort((a, b) => (a.modified < b.modified ? 1 : -1));
    return NextResponse.json({ ok: true, images });
  } catch (err) {
    console.error("[images:list]", err);
    return NextResponse.json({ ok: false, error: "Could not read the image library" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const { error } = await apiAdmin(req); if (error) return error;
  try {
    const form = await req.formData();
    const result = await saveUploadedImage(form.get("file"));
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
    }
    return NextResponse.json({ ok: true, image: result.image });
  } catch (err) {
    console.error("[images:upload]", err);
    return NextResponse.json({ ok: false, error: "Upload failed" }, { status: 500 });
  }
}
