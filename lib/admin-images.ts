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

/** Uploads a new image (JPEG, PNG or SVG — enforced again by the server). */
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

export type MultiUploadResult = {
  uploaded: LibraryImage[];
  failed: { fileName: string; error: string }[];
};

/**
 * Uploads several images one after another (so a slow connection or one bad
 * file never blocks the rest). Returns what was added and what failed.
 */
export async function uploadLibraryImages(
  files: File[],
  onProgress?: (done: number, total: number) => void
): Promise<MultiUploadResult> {
  const result: MultiUploadResult = { uploaded: [], failed: [] };
  for (let i = 0; i < files.length; i++) {
    try {
      result.uploaded.push(await uploadLibraryImage(files[i]));
    } catch (e) {
      result.failed.push({ fileName: files[i].name, error: e instanceof Error ? e.message : "Upload failed" });
    }
    onProgress?.(i + 1, files.length);
  }
  return result;
}

/** Short sentence describing a multi-upload result, for toasts. */
export function describeUpload(r: MultiUploadResult): { message: string; type: "success" | "error" } {
  const ok = r.uploaded.length;
  const bad = r.failed.length;
  if (bad === 0) return { message: ok === 1 ? "Image added to the library" : `${ok} images added to the library`, type: "success" };
  const first = r.failed[0];
  const reason = `${first.fileName}: ${first.error}`;
  if (ok === 0) return { message: bad === 1 ? reason : `${bad} images failed — ${reason}`, type: "error" };
  return { message: `${ok} added, ${bad} failed — ${reason}`, type: "error" };
}

/** Renames an image (extension is kept). Cards that use it are updated automatically. */
export async function renameLibraryImage(name: string, newName: string): Promise<LibraryImage> {
  const res = await fetch(`/api/admin/images/${encodeURIComponent(name)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: newName }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) {
    throw new Error(data?.error || "Could not rename the image");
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
