"use client";

import { useEffect, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { AdminLabel } from "@/components/admin/ui";
import { ImageLibraryPicker, IMAGE_RENAMED_EVENT } from "@/components/admin/ImageLibraryPicker";

/**
 * UploadField — image field for contact-card images (team photo, card logo,
 * QR center icon). Two ways to set the value:
 *   1. Click "Add image" — opens the Images library (ImageLibraryPicker):
 *      pick an image that is already uploaded (the same file can be linked
 *      from many places — nothing is copied) or add a new JPEG/PNG/SVG straight
 *      from the picker.
 *   2. Type/paste any URL or site path (e.g. /uploads/photo.jpg).
 *
 * Shows a live preview thumbnail + a clear button. No folders, no per-card
 * copies — the field stores a URL pointing at the one shared image file.
 */
export function UploadField({
  label,
  value,
  onChange,
  error,
  hint,
  showPreview = true,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: string;
  /** Show the small thumbnail next to the field (turn off when the page already shows a big preview). */
  showPreview?: boolean;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);

  // If the image this field points at gets renamed (in the picker), follow the
  // new link — otherwise saving the card would store the old, now-missing link.
  useEffect(() => {
    const handler = (e: Event) => {
      const d = (e as CustomEvent<{ from?: string; to?: string }>).detail;
      if (d?.from && d.to && d.from === value) onChange(d.to);
    };
    window.addEventListener(IMAGE_RENAMED_EVENT, handler);
    return () => window.removeEventListener(IMAGE_RENAMED_EVENT, handler);
  }, [value, onChange]);

  return (
    <div>
      <AdminLabel>{label}</AdminLabel>
      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
        {showPreview && (
        <div className="w-12 h-12 rounded-lg overflow-hidden bg-[var(--admin-border-soft,#F1F5F9)] border border-[var(--admin-border-color,#E2E8F0)] flex items-center justify-center flex-shrink-0">
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="Preview" className="w-full h-full object-cover" />
          ) : (
            <ImagePlus size={16} className="text-[var(--admin-muted-color,#64748B)]" />
          )}
        </div>
        )}
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="/uploads/... or https://..."
          aria-invalid={error ? true : undefined}
          className={`flex-1 min-w-0 basis-[calc(100%-4rem)] sm:basis-auto px-3 py-2 text-[14px] rounded-lg border bg-white font-mono ${
            error ? "border-[var(--admin-danger,#EF4444)]" : "border-[var(--admin-border-color,#E2E8F0)]"
          }`}
        />
        {value && (
          <button
            type="button"
            onClick={() => onChange("")}
            className="p-2 rounded-lg border border-[var(--admin-border-color,#E2E8F0)] hover:bg-[var(--admin-bg-soft,#F8FAFC)] text-[var(--admin-muted-color,#64748B)]"
            aria-label="Clear image"
          >
            <X size={14} />
          </button>
        )}
        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--admin-border-color,#E2E8F0)] bg-white hover:bg-[var(--admin-bg-soft,#F8FAFC)] text-[13px] font-medium text-[var(--admin-text-color,#0F172A)]"
        >
          <ImagePlus size={14} />
          Add images
        </button>
      </div>
      {error && <p role="alert" className="mt-1.5 text-[12px] font-medium text-[var(--admin-danger,#EF4444)]">{error}</p>}
      {hint && !error && <p className="mt-1.5 text-[12px] text-[var(--admin-muted-color,#64748B)]">{hint}</p>}

      <ImageLibraryPicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={onChange}
      />
    </div>
  );
}
