/**
 * Client-side helpers for the admin Images library.
 *
 * Shared by the /superadmin/images page and the ImageLibraryPicker modal
 * (opened from UploadField's "Add image" button) so both talk to the same
 * API with the same error handling.
 */

export type LibraryImage = {
  /** Stored file name, e.g. "1730000000000-a1b2c3d4.png". */
  name: string;
  /** Public path served by /uploads/[...path] — what cards link to. */
  url: string;
  /** File size in bytes. */
  size: number;
  contentType: string;
  /** ISO timestamp of the file's last modification. */
  modified: string;
};

/** Lists every image in the library (one flat pool, no folders). */
export async function listLibraryImages(): Promise<LibraryImage[]> {
  const res = await fetch("/api/admin/images");
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || "Could not load the image library");
  }
  return data.images as LibraryImage[];
}

/** Uploads a new image (JPEG/PNG only — enforced again by the server). */
export async function uploadLibraryImage(file: File): Promise<LibraryImage> {
  const body = new FormData();
  body.append("file", file);
  const res = await fetch("/api/admin/images", { method: "POST", body });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || "Upload failed");
  }
  return data.image as LibraryImage;
}

/** Deletes an image from the library AND from the server's storage. */
export async function deleteLibraryImage(name: string): Promise<void> {
  const res = await fetch(`/api/admin/images/${encodeURIComponent(name)}`, { method: "DELETE" });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || "Could not delete the image");
  }
}

/** 1023 B → "1023 B", 1.5 MB → "1.5 MB" — for the tile metadata line. */
export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
