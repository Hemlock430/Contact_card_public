import { db } from "@/lib/db";

/**
 * Uploaded images live in the database (table UploadedImage), not in a folder
 * on the server — hosting that rebuilds the app folder on every deploy would
 * otherwise delete them. This is the one place that reads an image back.
 */
export async function getStoredImage(name: string): Promise<{ data: Buffer; contentType: string; size: number } | null> {
  if (!/^[A-Za-z0-9._-]+$/.test(name) || name.includes("..")) return null;
  try {
    const row = await db.uploadedImage.findUnique({
      where: { name },
      select: { data: true, contentType: true, size: true },
    });
    if (!row) return null;
    return { data: Buffer.from(row.data), contentType: row.contentType, size: row.size };
  } catch {
    // Table missing / database unavailable: behave as "no stored image" so the
    // legacy file fallbacks (public/uploads) still work.
    return null;
  }
}
