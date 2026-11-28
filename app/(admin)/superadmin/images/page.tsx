"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Eye, ImagePlus, Images, Loader2, Trash2 } from "lucide-react";
import {
  AdminButton,
  AdminCard,
  AdminEmptyState,
  AdminLoading,
  AdminModal,
  AdminPageHeader,
  AdminToast,
  AdminTooltip,
} from "@/components/admin/ui";
import { useConfirm } from "@/components/admin/ConfirmDialog";
import {
  deleteLibraryImage,
  formatBytes,
  listLibraryImages,
  uploadLibraryImage,
  type LibraryImage,
} from "@/lib/admin-images";

/**
 * /superadmin/images — the Images library (the restored media library,
 * renamed to "Images").
 *
 * Deliberately simple: add (JPEG/PNG only), preview, delete. No folders and
 * no database rows — one flat pool of files in storage/uploads. Images are
 * linked by URL, so the same file can be used by many cards without copies;
 * deleting an image here really deletes the file from the server (any card
 * still pointing at it will show a broken image).
 */
export default function ImagesPage() {
  const [images, setImages] = useState<LibraryImage[] | null>(null); // null = loading
  const [loadError, setLoadError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [deletingName, setDeletingName] = useState<string | null>(null);
  const [preview, setPreview] = useState<LibraryImage | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { confirm, ConfirmDialog } = useConfirm();

  const load = useCallback(async () => {
    setLoadError("");
    try {
      setImages(await listLibraryImages());
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Could not load the image library");
      setImages([]);
    }
  }, []);

  // Deferred to a macrotask so the effect body doesn't synchronously call
  // setState (same pattern as AdminShell's session check).
  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  const handleFile = async (file: File) => {
    setUploading(true);
    try {
      await uploadLibraryImage(file);
      setToast({ message: "Image added to the library", type: "success" });
      await load();
    } catch (e) {
      setToast({
        message: e instanceof Error ? e.message : "Upload failed",
        type: "error",
      });
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleDelete = useCallback(
    async (img: LibraryImage) => {
      const ok = await confirm({
        title: "Delete image",
        message: `"${img.name}" will be permanently deleted from the server. Any card that still uses it will show a broken image.`,
        confirmText: "Delete",
        variant: "danger",
      });
      if (!ok) return;
      setDeletingName(img.name);
      try {
        await deleteLibraryImage(img.name);
        setToast({ message: "Image deleted", type: "success" });
        setPreview((current) => (current?.name === img.name ? null : current));
        await load();
      } catch (e) {
        setToast({
          message: e instanceof Error ? e.message : "Could not delete the image",
          type: "error",
        });
      } finally {
        setDeletingName(null);
      }
    },
    [confirm, load]
  );

  const deleteButtons = (img: LibraryImage) => (
    <AdminTooltip content="Delete from server">
      <button
        type="button"
        onClick={() => void handleDelete(img)}
        disabled={deletingName === img.name}
        aria-label={`Delete ${img.name}`}
        className="p-1.5 rounded-lg text-[var(--admin-muted-color,#64748B)] hover:bg-[var(--admin-danger-light,#FEF2F2)] hover:text-[var(--admin-danger,#EF4444)] transition-colors disabled:opacity-60"
      >
        {deletingName === img.name ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
      </button>
    </AdminTooltip>
  );

  return (
    <>
      <AdminPageHeader
        title="Images"
        description="A shared pool of images for contact cards — team photos, card logos and QR icons. Only JPEG and PNG can be added. Deleting an image removes the file from the server for real."
        action={
          <AdminButton type="button" loading={uploading} onClick={() => fileRef.current?.click()}>
            <ImagePlus size={15} /> Add image
          </AdminButton>
        }
      />

      <AdminCard>
        {images === null ? (
          <AdminLoading variant="grid" count={8} />
        ) : loadError ? (
          <div className="py-8 text-center">
            <p role="alert" className="text-[14px] font-medium text-[var(--admin-danger,#EF4444)]">{loadError}</p>
            <AdminButton type="button" variant="outline" className="mt-3" onClick={() => void load()}>
              Try again
            </AdminButton>
          </div>
        ) : images.length === 0 ? (
          <AdminEmptyState
            icon={Images}
            message="No images yet"
            subtext='Click "Add image" to upload a JPEG or PNG (max 8 MB). Images you add here can be picked on every card.'
          />
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3 sm:gap-4">
            {images.map((img) => (
              <div
                key={img.name}
                className="rounded-lg border border-[var(--admin-border-color,#E2E8F0)] bg-white overflow-hidden shadow-[var(--admin-shadow-xs)]"
              >
                <button
                  type="button"
                  onClick={() => setPreview(img)}
                  className="block w-full aspect-square bg-[var(--admin-border-soft,#F1F5F9)] focus:outline-none focus:ring-2 focus:ring-[var(--admin-primary,#003CBE)]/30"
                  aria-label={`Preview ${img.name}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.url} alt={img.name} className="w-full h-full object-cover" loading="lazy" />
                </button>
                <div className="flex items-center justify-between gap-1 px-2.5 py-2 border-t border-[var(--admin-border-color,#E2E8F0)]">
                  <div className="min-w-0">
                    <p className="text-[12px] font-medium text-[var(--admin-text-color,#0F172A)] truncate" title={img.name}>
                      {img.name}
                    </p>
                    <p className="text-[11px] text-[var(--admin-muted-color,#64748B)]">
                      {formatBytes(img.size)} · {new Date(img.modified).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5 flex-shrink-0">
                    <AdminTooltip content="Preview">
                      <button
                        type="button"
                        onClick={() => setPreview(img)}
                        aria-label={`Preview ${img.name}`}
                        className="p-1.5 rounded-lg text-[var(--admin-muted-color,#64748B)] hover:bg-[var(--admin-border-soft,#F1F5F9)] hover:text-[var(--admin-text-color,#0F172A)] transition-colors"
                      >
                        <Eye size={14} />
                      </button>
                    </AdminTooltip>
                    {deleteButtons(img)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </AdminCard>

      <AdminModal
        open={preview !== null}
        onClose={() => setPreview(null)}
        title={preview?.name || "Preview"}
        size="lg"
        footer={
          <>
            {preview && (
              <AdminButton
                type="button"
                variant="danger"
                loading={deletingName === preview.name}
                onClick={() => preview && void handleDelete(preview)}
              >
                <Trash2 size={14} /> Delete
              </AdminButton>
            )}
            <AdminButton type="button" variant="ghost" onClick={() => setPreview(null)}>
              Close
            </AdminButton>
          </>
        }
      >
        {preview && (
          <div className="space-y-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={preview.url}
              alt={preview.name}
              className="mx-auto max-h-[60vh] w-auto max-w-full rounded-lg border border-[var(--admin-border-color,#E2E8F0)]"
            />
            <p className="text-[12px] text-[var(--admin-muted-color,#64748B)] text-center">
              {formatBytes(preview.size)} · added {new Date(preview.modified).toLocaleString()}
            </p>
            <p className="text-[12px] text-[var(--admin-muted-color,#64748B)] font-mono text-center break-all">
              {preview.url}
            </p>
          </div>
        )}
      </AdminModal>

      {toast && <AdminToast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      {ConfirmDialog}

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
    </>
  );
}
