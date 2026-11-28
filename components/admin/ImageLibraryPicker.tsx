"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Upload } from "lucide-react";
import { AdminButton, AdminModal } from "@/components/admin/ui";
import { listLibraryImages, uploadLibraryImage, formatBytes, type LibraryImage } from "@/lib/admin-images";

/**
 * ImageLibraryPicker — the Images library, opened as a chooser.
 *
 * Every "Add image" option on the card editor (team photo, card logo,
 * QR center icon) opens this modal. It lists everything already uploaded so
 * the SAME image file can be linked from several places — picking an image
 * only sets its URL, nothing is copied, so one uploaded file can serve many
 * cards. A new JPEG/PNG can also be added straight from here; it lands in
 * the library and is selected immediately.
 *
 * Preview and delete live on /superadmin/images (the Images page).
 */
export function ImageLibraryPicker({
  open,
  onClose,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  /** Called with the public URL of the chosen image. */
  onSelect: (url: string) => void;
}) {
  const [images, setImages] = useState<LibraryImage[] | null>(null); // null = loading
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      setImages(await listLibraryImages());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the image library");
      setImages([]);
    }
  }, []);

  // Deferred to a macrotask so the effect body doesn't synchronously call
  // setState (same pattern as AdminShell's session check).
  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [open, load]);

  const handleFile = async (file: File) => {
    setUploading(true);
    setError("");
    try {
      const image = await uploadLibraryImage(file);
      onSelect(image.url); // a fresh upload is immediately the chosen image
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const choose = (img: LibraryImage) => {
    onSelect(img.url);
    onClose();
  };

  return (
    <AdminModal
      open={open}
      onClose={onClose}
      title="Choose an image"
      size="lg"
      footer={
        <>
          <span className="mr-auto text-[12px] text-[var(--admin-muted-color,#64748B)] hidden sm:block">
            Only JPEG and PNG · max 8 MB
          </span>
          <AdminButton
            type="button"
            variant="outline"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
          >
            {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
            {uploading ? "Uploading..." : "Add image"}
          </AdminButton>
          <AdminButton type="button" variant="ghost" onClick={onClose}>
            Cancel
          </AdminButton>
        </>
      }
    >
      {error && (
        <p role="alert" className="mb-3 text-[13px] font-medium text-[var(--admin-danger,#EF4444)]">
          {error}
        </p>
      )}
      <p className="mb-3 text-[13px] text-[var(--admin-muted-color,#64748B)]">
        Pick one from the library — the same file can be linked from several places, nothing is copied.
      </p>

      {images === null ? (
        <div className="flex items-center justify-center py-12" aria-busy="true" aria-label="Loading images">
          <Loader2 size={24} className="animate-spin text-[var(--admin-primary,#003CBE)]" />
        </div>
      ) : images.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 text-center">
          <div className="w-14 h-14 rounded-xl bg-[var(--admin-border-soft,#F1F5F9)] flex items-center justify-center mb-4">
            <ImagePlus size={26} className="text-[var(--admin-muted-soft,#94A3B8)]" />
          </div>
          <p className="text-[15px] font-medium text-[var(--admin-text-color,#0F172A)]">The library is empty</p>
          <p className="text-[13px] text-[var(--admin-muted-color,#64748B)] mt-1">
            Click &quot;Add image&quot; to upload a JPEG or PNG.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
          {images.map((img) => (
            <button
              key={img.name}
              type="button"
              onClick={() => choose(img)}
              className="group rounded-lg border border-[var(--admin-border-color,#E2E8F0)] overflow-hidden bg-[var(--admin-border-soft,#F1F5F9)] hover:border-[var(--admin-primary,#003CBE)] hover:shadow-[var(--admin-shadow-md)] transition-all text-left focus:outline-none focus:ring-2 focus:ring-[var(--admin-primary,#003CBE)]/30"
              aria-label={`Use ${img.name}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.url} alt={img.name} className="w-full aspect-square object-cover" loading="lazy" />
              <span className="block px-2 py-1.5 border-t border-[var(--admin-border-color,#E2E8F0)] bg-white">
                <span className="block text-[11px] font-medium text-[var(--admin-text-color,#0F172A)] truncate">
                  {img.name}
                </span>
                <span className="block text-[10px] text-[var(--admin-muted-color,#64748B)]">
                  {formatBytes(img.size)}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFile(f);
        }}
      />
    </AdminModal>
  );
}
