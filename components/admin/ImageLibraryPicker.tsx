"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, Images, LayoutGrid, List, Loader2, Pencil, Upload } from "lucide-react";
import { AdminButton, AdminModal } from "@/components/admin/ui";
import {
  listLibraryImages,
  uploadLibraryImages,
  renameLibraryImage,
  describeUpload,
  formatBytes,
  type LibraryImage,
} from "@/lib/admin-images";

type ViewMode = "grid" | "thumbnail" | "list";

// Same key as the Images page, so the chosen view is remembered in both places.
const VIEW_STORAGE_KEY = "hemlock.images.view";

/** Fired after a rename so any open form field pointing at the old link follows it. */
export const IMAGE_RENAMED_EVENT = "cc:image-renamed";

const VIEWS: { id: ViewMode; label: string; icon: typeof LayoutGrid }[] = [
  { id: "grid", label: "Grid", icon: LayoutGrid },
  { id: "thumbnail", label: "Thumbnail", icon: Images },
  { id: "list", label: "List", icon: List },
];

const baseName = (name: string) => name.replace(/\.[^.]+$/, "");
const extOf = (name: string) => (name.match(/\.[^.]+$/) || [""])[0];

/**
 * ImageLibraryPicker — the Images library, opened as a chooser.
 *
 * Every "Add image" option on the card editor (team photo, card logo,
 * QR center icon) opens this large window. It lists everything already
 * uploaded so the SAME image file can be linked from several places —
 * picking an image only sets its URL, nothing is copied.
 *
 *   • Add images — choose one OR SEVERAL files from your computer at once.
 *     A single new image is used immediately; several are added to the
 *     library and the window stays open so you can click the one you want.
 *   • Rename — the pencil on every image renames the file; every card that
 *     uses it is updated automatically.
 *   • Grid, Thumbnail and List views, like the Images page.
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
  const [notice, setNotice] = useState("");
  const [view, setView] = useState<ViewMode>("grid");
  const [renaming, setRenaming] = useState<LibraryImage | null>(null);
  const [newName, setNewName] = useState("");
  const [renameBusy, setRenameBusy] = useState(false);
  const [renameError, setRenameError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  // Restore the saved view after mount (localStorage is browser-only).
  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(VIEW_STORAGE_KEY);
        if (saved === "grid" || saved === "thumbnail" || saved === "list") setView(saved);
      } catch {
        /* private mode — default view */
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const changeView = (next: ViewMode) => {
    setView(next);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, next);
    } catch {
      /* the view just won't be remembered */
    }
  };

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

  const handleFiles = async (list: FileList | null) => {
    const files = Array.from(list ?? []);
    if (files.length === 0) return;
    setUploading(true);
    setError("");
    setNotice("");
    try {
      const result = await uploadLibraryImages(files);
      if (result.uploaded.length === 1 && files.length === 1) {
        onSelect(result.uploaded[0].url); // one fresh upload is immediately the chosen image
        onClose();
        return;
      }
      const { message, type } = describeUpload(result);
      if (type === "error") setError(message);
      else setNotice(`${message} — click the one you want to use.`);
      await load();
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const choose = (img: LibraryImage) => {
    onSelect(img.url);
    onClose();
  };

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
      window.dispatchEvent(
        new CustomEvent(IMAGE_RENAMED_EVENT, { detail: { from: renaming.url, to: updated.url } })
      );
      setNotice(`Renamed to ${updated.name}`);
      setRenaming(null);
      await load();
    } catch (e) {
      setRenameError(e instanceof Error ? e.message : "Could not rename the image");
    } finally {
      setRenameBusy(false);
    }
  };

  const pencil = (img: LibraryImage, className: string, size = 14) => (
    <button
      type="button"
      onClick={() => openRename(img)}
      aria-label={`Rename ${img.name}`}
      title="Rename"
      className={className}
    >
      <Pencil size={size} />
    </button>
  );

  return (
    <>
      <AdminModal
        open={open}
        onClose={onClose}
        title="Choose an image"
        size="xxl"
        bodyClassName="p-4 sm:p-6 overflow-y-auto min-h-[60vh]"
        footer={
          <>
            <span className="mr-auto text-[12px] text-[var(--admin-muted-color,#64748B)] hidden sm:block">
              JPEG, PNG or SVG · max 8 MB each (SVG max 2 MB) · you can pick several files at once
            </span>
            <AdminButton
              type="button"
              variant="outline"
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
            >
              {uploading ? <Loader2 size={14} className="animate-spin" /> : <Upload size={14} />}
              {uploading ? "Uploading..." : "Add images"}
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
        {notice && (
          <p
            role="status"
            className="mb-3 text-[13px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200/70 rounded-lg px-3 py-2"
          >
            {notice}
          </p>
        )}

        <div className="mb-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <p className="text-[13px] text-[var(--admin-muted-color,#64748B)]">
            Click an image to use it. Use the pencil to rename. The same file can be used on several cards — nothing is copied.
          </p>
          <div
            role="group"
            aria-label="Image view"
            className="inline-flex items-center self-start rounded-lg border border-[var(--admin-border-color,#E2E8F0)] bg-white p-0.5"
          >
            {VIEWS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => changeView(id)}
                aria-pressed={view === id}
                title={`${label} view`}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors ${
                  view === id
                    ? "bg-[var(--admin-primary,#003CBE)] text-white"
                    : "text-[var(--admin-muted-color,#64748B)] hover:bg-[var(--admin-border-soft,#F1F5F9)] hover:text-[var(--admin-text-color,#0F172A)]"
                }`}
              >
                <Icon size={14} />
                {label}
              </button>
            ))}
          </div>
        </div>

        {images === null ? (
          <div className="flex items-center justify-center py-16" aria-busy="true" aria-label="Loading images">
            <Loader2 size={24} className="animate-spin text-[var(--admin-primary,#003CBE)]" />
          </div>
        ) : images.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="w-14 h-14 rounded-xl bg-[var(--admin-border-soft,#F1F5F9)] flex items-center justify-center mb-4">
              <ImagePlus size={26} className="text-[var(--admin-muted-soft,#94A3B8)]" />
            </div>
            <p className="text-[15px] font-medium text-[var(--admin-text-color,#0F172A)]">The library is empty</p>
            <p className="text-[13px] text-[var(--admin-muted-color,#64748B)] mt-1">
              Click &quot;Add images&quot; to upload JPEG, PNG or SVG files — you can choose several at once.
            </p>
          </div>
        ) : view === "grid" ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
            {images.map((img) => (
              <div
                key={img.name}
                className="relative rounded-xl border border-[var(--admin-border-color,#E2E8F0)] overflow-hidden bg-white hover:border-[var(--admin-primary,#003CBE)]/50 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => choose(img)}
                  className="block w-full text-left focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[var(--admin-primary,#003CBE)]/30"
                  aria-label={`Use ${img.name}`}
                >
                  <span className="block bg-[var(--admin-border-soft,#F1F5F9)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img.url} alt={img.name} className="w-full aspect-square object-cover" loading="lazy" />
                  </span>
                  <span className="block px-3 py-2.5 pr-10 border-t border-[var(--admin-border-color,#E2E8F0)]">
                    <span className="block text-[12px] font-medium text-[var(--admin-text-color,#0F172A)] truncate">
                      {img.name}
                    </span>
                    <span className="block text-[11px] text-[var(--admin-muted-color,#64748B)]">
                      {formatBytes(img.size)} · {new Date(img.modified).toLocaleDateString()}
                    </span>
                  </span>
                </button>
                {pencil(
                  img,
                  "absolute bottom-2 right-2 p-1.5 rounded-lg border border-[var(--admin-border-color,#E2E8F0)] bg-white text-[var(--admin-muted-color,#64748B)] hover:text-[var(--admin-primary,#003CBE)] hover:border-[var(--admin-primary,#003CBE)]/40 transition-colors"
                )}
              </div>
            ))}
          </div>
        ) : view === "thumbnail" ? (
          <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 xl:grid-cols-10 gap-2.5">
            {images.map((img) => (
              <div
                key={img.name}
                className="group relative aspect-square rounded-lg border border-[var(--admin-border-color,#E2E8F0)] bg-[var(--admin-border-soft,#F1F5F9)] overflow-hidden hover:border-[var(--admin-primary,#003CBE)] transition-colors"
              >
                <button
                  type="button"
                  onClick={() => choose(img)}
                  title={img.name}
                  aria-label={`Use ${img.name}`}
                  className="block w-full h-full focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[var(--admin-primary,#003CBE)]/40"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.url} alt={img.name} className="w-full h-full object-cover" loading="lazy" />
                </button>
                {pencil(
                  img,
                  "absolute top-1 right-1 p-1 rounded-md bg-black/60 text-white opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity",
                  12
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-[var(--admin-border-color,#E2E8F0)] divide-y divide-[var(--admin-border-color,#E2E8F0)] overflow-hidden">
            {images.map((img) => (
              <div key={img.name} className="flex items-center bg-white hover:bg-[var(--admin-border-soft,#F1F5F9)] transition-colors">
                <button
                  type="button"
                  onClick={() => choose(img)}
                  aria-label={`Use ${img.name}`}
                  className="flex-1 min-w-0 flex items-center gap-3 px-3 py-2.5 text-left focus:outline-none focus:bg-[var(--admin-border-soft,#F1F5F9)]"
                >
                  <span className="block w-12 h-12 rounded-lg overflow-hidden flex-shrink-0 border border-[var(--admin-border-color,#E2E8F0)] bg-[var(--admin-border-soft,#F1F5F9)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img.url} alt={img.name} className="w-full h-full object-cover" loading="lazy" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium text-[var(--admin-text-color,#0F172A)] truncate">
                      {img.name}
                    </span>
                    <span className="block text-[11px] text-[var(--admin-muted-color,#64748B)]">
                      {formatBytes(img.size)} · {new Date(img.modified).toLocaleString()}
                    </span>
                  </span>
                  <span className="text-[12px] font-medium text-[var(--admin-primary,#003CBE)] flex-shrink-0">Use</span>
                </button>
                {pencil(
                  img,
                  "mr-3 p-2 rounded-lg text-[var(--admin-muted-color,#64748B)] hover:bg-white hover:text-[var(--admin-primary,#003CBE)] transition-colors"
                )}
              </div>
            ))}
          </div>
        )}

        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/svg+xml,.svg"
          multiple
          className="hidden"
          onChange={(e) => void handleFiles(e.target.files)}
        />
      </AdminModal>

      <AdminModal
        open={open && renaming !== null}
        onClose={() => (renameBusy ? undefined : setRenaming(null))}
        title="Rename image"
        size="sm"
        footer={
          <>
            <AdminButton type="button" variant="ghost" onClick={() => setRenaming(null)} disabled={renameBusy}>
              Cancel
            </AdminButton>
            <AdminButton type="submit" form="picker-rename-form" loading={renameBusy} disabled={!newName.trim()}>
              Save name
            </AdminButton>
          </>
        }
      >
        {renaming && (
          <form
            id="picker-rename-form"
            onSubmit={(e) => {
              e.preventDefault();
              void submitRename();
            }}
            className="space-y-3"
          >
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={renaming.url}
                alt=""
                className="w-14 h-14 rounded-lg object-cover border border-[var(--admin-border-color,#E2E8F0)]"
              />
              <p className="text-[12px] text-[var(--admin-muted-color,#64748B)] break-all">
                Current name: {renaming.name}
              </p>
            </div>
            <div>
              <label
                htmlFor="picker-rename-input"
                className="block text-[13px] font-medium text-[var(--admin-text-color,#0F172A)] mb-1.5"
              >
                New name
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="picker-rename-input"
                  autoFocus
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  maxLength={80}
                  placeholder="e.g. hem-profile-photo"
                  className="flex-1 px-3.5 py-2.5 rounded-lg border border-[var(--admin-border-color,#E2E8F0)] bg-white text-[14px] focus:outline-none focus:ring-2 focus:ring-[var(--admin-primary,#003CBE)]/15"
                />
                <span className="text-[14px] text-[var(--admin-muted-color,#64748B)] font-mono">
                  {extOf(renaming.name)}
                </span>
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
    </>
  );
}
