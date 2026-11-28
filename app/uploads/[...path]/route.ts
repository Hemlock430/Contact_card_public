import { NextResponse } from "next/server";
import { existsSync, statSync } from "fs";
import { readFile } from "fs/promises";
import path from "path";
import { getStoredImage } from "@/lib/stored-images";

/**
 * GET /uploads/<filename> — serves uploaded images at runtime.
 *
 * Why this exists: Next.js only serves files that were inside public/ at
 * BUILD time. Images uploaded after deployment (team photos, card logos,
 * QR icons) live in <project>/storage/uploads/ and would 404 without this
 * handler. Legacy assets that shipped inside public/uploads (existing card
 * photos, logos) keep working: this handler is the FALLBACK — Next serves
 * the static file first when it exists.
 *
 * Security:
 *   • Only flat file names are accepted — no slashes, no "..", nothing that
 *     can traverse outside the two upload directories.
 *   • Extension → MIME whitelist only; unknown types are rejected.
 *   • Immutable cache (uploaded files are content-addressed by timestamp+rand).
 */
export const dynamic = "force-dynamic";

const MIME_BY_EXT: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

function notFound() {
  return new NextResponse("Not found", { status: 404 });
}

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: segments } = await params;

  // Flat files only: exactly one segment, no traversal tricks.
  if (!segments || segments.length !== 1) return notFound();
  const name = segments[0];
  if (!/^[A-Za-z0-9._-]+$/.test(name) || name.includes("..")) return notFound();

  const ext = path.extname(name).toLowerCase();
  const mime = MIME_BY_EXT[ext];
  if (!mime) return notFound();

  // 1) The database (where uploads are stored now — survives redeploys).
  const stored = await getStoredImage(name);
  if (stored) {
    return new NextResponse(new Uint8Array(stored.data), {
      status: 200,
      headers: {
        "Content-Type": stored.contentType,
        "Content-Length": String(stored.data.length),
        // Names can be renamed/reused, so no "immutable": a short cache keeps it fast but fresh.
        "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  // 2) Search order: storage/uploads (older runtime uploads) → public/uploads (legacy).
  const candidates = [
    path.join(process.cwd(), "storage", "uploads", name),
    path.join(process.cwd(), "public", "uploads", name),
  ];

  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue;
    const stat = statSync(candidate);
    if (!stat.isFile()) continue;
    try {
      const data = await readFile(candidate);
      return new NextResponse(new Uint8Array(data), {
        status: 200,
        headers: {
          "Content-Type": mime,
          "Content-Length": String(stat.size),
          "Cache-Control": "public, max-age=31536000, immutable",
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch {
      return notFound();
    }
  }

  return notFound();
}
