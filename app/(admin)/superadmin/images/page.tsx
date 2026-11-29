"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Eye, ImagePlus, Images, LayoutGrid, List, Loader2, Pencil, Trash2, UploadCloud } from "lucide-react";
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
  describeUpload,
  formatBytes,
  listLibraryImages,
  renameLibraryImage,
  uploadLibraryImages,
  type LibraryImage,
} from "@/lib/admin-images";

/**
 * /superadmin/images — the Images library (the restored media library,
 * renamed to "Images").
 *
 * Deliberately simple: add (JPEG/PNG/SVG), preview, delete, in three view
 * modes — Grid (large cards with details), Thumbnail (small square tiles)
 * and List (one row per image). No folders and no database rows — one flat
 * pool of files in storage/uploads. Images are linked by URL, so the same
 * file can be used by many cards without copies; deleting an image here
 * really deletes the file from the server (any card still pointing at it
 * will show a broken image).
 */

/** The three ways to browse the library. */
type ViewMode = "grid" | "thumbnail" | "list";

/** The chosen view survives reloads (per browser, like the rest of the admin UI). */
const VIEW_STORAGE_KEY = "hemlock.images.view";

const VIEWS: { id: ViewMode; label: string; icon: typeof LayoutGrid }[] = [
  { id: "grid", label: "Grid", icon: LayoutGrid },
  { id: "thumbnail", label: "Thumbnail", icon: Images },
  { id: "list", label: "List", icon: List },
];

export default function ImagesPage() {
  const [images, setImages] = useState<LibraryImage[] | null>(null); // null = loading
  const [loadError, setLoadError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [deletingName, setDeletingName] = useState<string | null>(null);
  const [preview, setPreview] = useState<LibraryImage | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
  const [view, setView] = useState<ViewMode>("grid");
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [renaming, setRenaming] = useState<LibraryImage | null>(null);
  const [newName, setNewName] = useState("");
  const [renameBusy, setRenameBusy] = useState(false);
  const [renameError, setRenameError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const { confirm, ConfirmDialog } = useConfirm();

  // Restore the saved view after mount — localStorage is browser-only, so the
  // server render (and the first client render) always starts with the grid.
  // Deferred to a macrotask so the effect body doesn't synchronously call
  // setState (same pattern as AdminShell's session check).
  useEffect(() => {
    const id = window.setTimeout(() => {
      const saved = window.localStorage.getItem(VIEW_STORAGE_KEY);
      if (saved === "grid" || saved === "thumbnail" || saved === "list") setView(saved);
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const changeView = (next: ViewMode) => {
    setView(next);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      /* private mode — the view just won't survive reloads */
    }
  };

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

  const handleFiles = async (list: FileList | File[] | null | undefined) => {
    const files = Array.from(list ?? []);
    if (files.length === 0) return;
    setUploading(true);
    setProgress({ done: 0, total: files.length });
    try {
      const result = await uploadLibraryImages(files, (done, total) => setProgress({ done, total }));
      const { message, type } = describeUpload(result);
      setToast({ message, type });
      await load();
    } finally {
      setUploading(false);
      setProgress(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const baseName = (name: string) => name.replace(/\.[^.]+$/, "");
  const extOf = (name: string) => (name.match(/\.[^.]+$/) || [""])[0];

  const openRename = (img: LibraryImage) => {
    setRenaming(img);
    setNewName(baseName(img.name));
    setRenameError("");
  };

  const submitRename = async () => {
    if (!renaming) return;
    setRenameBusy(true);
    setRenameError("");
    try {
      const updated = await renameLibraryImage(renaming.name, newName);
      setToast({ message: `Renamed to ${updated.name}`, type: "success" });
      setPreview((cur) => (cur && cur.name === renaming.name ? { ...cur, name: updated.name, url: updated.url } : cur));
      setRenaming(null);
      await load();
    } catch (e) {
      setRenameError(e instanceof Error ? e.message : "Could not rename the image");
    } finally {
      setRenameBusy(false);
    }
  };

  const handleDelete = useCallback(
    async (img: LibraryImage) => {
      const ok = await confirm({
        title: "Delete image",
        message: `"${img.name}" will be permanently deleted from the server. Any card that still uses it will have that image removed.`,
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

  const renameButton = (img: LibraryImage) => (
    <AdminTooltip content="Rename">
      <button
        type="button"
        onClick={() => openRename(img)}
        aria-label={`Rename ${img.name}`}
        className="p-1.5 rounded-lg text-[var(--admin-muted-color,#64748B)] hover:bg-[var(--admin-border-soft,#F1F5F9)] hover:text-[var(--admin-text-color,#0F172A)] transition-colors"
      >
        <Pencil size={14} />
      </button>
    </AdminTooltip>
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
        description="A shared pool of images for contact cards — team photos, card logos and QR icons. Add many at once, rename them, and reuse them anywhere. JPEG, PNG or SVG. Deleting an image removes the file for real."
        action={
          <>
            <div
              role="group"
              aria-label="Image view"
              className="inline-flex items-center rounded-lg border border-[var(--admin-border-color,#E2E8F0)] bg-white p-0.5 shadow-[var(--admin-shadow-xs)]"
            >
              {VIEWS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => changeView(id)}
                  aria-pressed={view === id}
                  title={`${label} view`}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                    view === id
                      ? "bg-[var(--admin-primary,#003CBE)] text-white"
                      : "text-[var(--admin-muted-color,#64748B)] hover:bg-[var(--admin-border-soft,#F1F5F9)] hover:text-[var(--admin-text-color,#0F172A)]"
                  }`}
                >
                  <Icon size={14} />
                  <span className="hidden md:inline">{label}</span>
                </button>
              ))}
            </div>
            <AdminButton type="button" loading={uploading} onClick={() => fileRef.current?.click()}>
              <ImagePlus size={15} />{" "}
              {progress ? `Uploading ${progress.done}/${progress.total}…` : "Add images"}
            </AdminButton>
          </>
        }
      />

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          void handleFiles(e.dataTransfer.files);
        }}
        onClick={() => fileRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") fileRef.current?.click();
        }}
        className={`mb-5 flex items-center justify-center gap-3 rounded-2xl border border-dashed px-4 py-5 text-[14px] cursor-pointer transition-colors ${
          dragOver
            ? "border-[var(--admin-primary,#003CBE)] bg-[var(--admin-primary,#003CBE)]/[0.05] text-[var(--admin-primary,#003CBE)]"
            : "border-slate-300 bg-white text-[var(--admin-muted-color,#64748B)] hover:bg-slate-50"
        }`}
      >
        <UploadCloud size={20} />
        <span>
          <strong className="font-semibold text-[var(--admin-text-color,#0F172A)]">Drag and drop images here</strong>
          {" "}or click to choose several at once · JPEG, PNG or SVG · max 8 MB each (SVG max 2 MB)
        </span>
      </div>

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
            subtext='Click "Add image" to upload a JPEG, PNG or SVG (max 8 MB, SVG max 2 MB). Images you add here can be picked on every card.'
          />
        ) : view === "grid" ? (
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
                    {renameButton(img)}
                    {deleteButtons(img)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : view === "thumbnail" ? (
          <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 xl:grid-cols-9 gap-2 sm:gap-2.5">
            {images.map((img) => (
              <div
                key={img.name}
                className="group relative aspect-square rounded-lg border border-[var(--admin-border-color,#E2E8F0)] bg-[var(--admin-border-soft,#F1F5F9)] overflow-hidden shadow-[var(--admin-shadow-xs)]"
                title={img.name}
              >
                <button
                  type="button"
                  onClick={() => setPreview(img)}
                  className="block w-full h-full focus:outline-none focus:ring-2 focus:ring-[var(--admin-primary,#003CBE)]/30"
                  aria-label={`Preview ${img.name}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.url} alt={img.name} className="w-full h-full object-cover" loading="lazy" />
                </button>
                {/* Overlay actions appear on hover/focus; on touch devices the
                    tap opens the preview modal, which has the Delete button. */}
                <div className="absolute inset-x-1 bottom-1 flex justify-center opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                  <span className="flex items-center gap-0.5 rounded-lg bg-black/60 backdrop-blur-sm p-0.5">
                    <AdminTooltip content="Preview">
                      <button
                        type="button"
                        onClick={() => setPreview(img)}
                        aria-label={`Preview ${img.name}`}
                        className="p-1.5 rounded-md text-white hover:bg-white/20 transition-colors"
                      >
                        <Eye size={13} />
                      </button>
                    </AdminTooltip>
                    <AdminTooltip content="Rename">
                      <button
                        type="button"
                        onClick={() => openRename(img)}
                        aria-label={`Rename ${img.name}`}
                        className="p-1.5 rounded-md text-white hover:bg-white/20 transition-colors"
                      >
                        <Pencil size={13} />
                      </button>
                    </AdminTooltip>
                    <AdminTooltip content="Delete from server">
                      <button
                        type="button"
                        onClick={() => void handleDelete(img)}
                        disabled={deletingName === img.name}
                        aria-label={`Delete ${img.name}`}
                        className="p-1.5 rounded-md text-white hover:bg-white/20 transition-colors disabled:opacity-60"
                      >
                        {deletingName === img.name ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
                      </button>
                    </AdminTooltip>
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div>
            {images.map((img) => (
              <div
                key={img.name}
                className="flex items-center gap-3 py-2.5 border-b border-[var(--admin-border-color,#E2E8F0)] last:border-b-0"
              >
                <button
                  type="button"
                  onClick={() => setPreview(img)}
                  className="block w-11 h-11 rounded-lg overflow-hidden flex-shrink-0 border border-[var(--admin-border-color,#E2E8F0)] bg-[var(--admin-border-soft,#F1F5F9)] focus:outline-none focus:ring-2 focus:ring-[var(--admin-primary,#003CBE)]/30"
                  aria-label={`Preview ${img.name}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.url} alt={img.name} className="w-full h-full object-cover" loading="lazy" />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-[var(--admin-text-color,#0F172A)] truncate" title={img.name}>
                    {img.name}
                  </p>
                  <p className="text-[11px] text-[var(--admin-muted-color,#64748B)]">
                    {formatBytes(img.size)} · modified {new Date(img.modified).toLocaleString()}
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
                  {renameButton(img)}
                  {deleteButtons(img)}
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
              <AdminButton type="button" variant="outline" onClick={() => openRename(preview)}>
                <Pencil size={14} /> Rename
              </AdminButton>
            )}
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

      <AdminModal
        open={renaming !== null}
        onClose={() => (renameBusy ? undefined : setRenaming(null))}
        title="Rename image"
        size="sm"
        footer={
          <>
            <AdminButton type="button" variant="ghost" onClick={() => setRenaming(null)} disabled={renameBusy}>
              Cancel
            </AdminButton>
            <AdminButton type="submit" form="rename-image-form" loading={renameBusy} disabled={!newName.trim()}>
              Save name
            </AdminButton>
          </>
        }
      >
        {renaming && (
          <form
            id="rename-image-form"
            onSubmit={(e) => {
              e.preventDefault();
              void submitRename();
            }}
            className="space-y-3"
          >
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={renaming.url} alt="" className="w-14 h-14 rounded-lg object-cover border border-[var(--admin-border-color,#E2E8F0)]" />
              <p className="text-[12px] text-[var(--admin-muted-color,#64748B)] break-all">Current name: {renaming.name}</p>
            </div>
            <div>
              <label htmlFor="rename-image-input" className="block text-[13px] font-medium text-[var(--admin-text-color,#0F172A)] mb-1.5">
                New name
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="rename-image-input"
                  autoFocus
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  maxLength={80}
                  placeholder="e.g. hem-profile-photo"
                  className="flex-1 px-3.5 py-2.5 rounded-lg border border-[var(--admin-border-color,#E2E8F0)] bg-white text-[14px] focus:outline-none focus:ring-2 focus:ring-[var(--admin-primary,#003CBE)]/15"
                />
                <span className="text-[14px] text-[var(--admin-muted-color,#64748B)] font-mono">{extOf(renaming.name)}</span>
              </div>
              <p className="mt-1.5 text-[12px] text-[var(--admin-muted-color,#64748B)]">
                Letters, numbers, dashes and underscores. Spaces become dashes. Cards that use this image update automatically.
              </p>
            </div>
            {renameError && (
              <p role="alert" className="text-[13px] font-medium text-[var(--admin-danger,#EF4444)]">
                {renameError}
              </p>
            )}
          </form>
        )}
      </AdminModal>

      {toast && <AdminToast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}
      {ConfirmDialog}

      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/svg+xml,.svg"
        multiple
        className="hidden"
        onChange={(e) => void handleFiles(e.target.files)}
      />
    </>
  );
}
