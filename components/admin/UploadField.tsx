"use client";

import { useRef, useState } from "react";
import { ImagePlus, Loader2, X } from "lucide-react";
import { AdminLabel } from "@/components/admin/ui";

/**
 * UploadField — lightweight replacement for the old MediaLibrary-backed
 * ImagePicker. Two ways to set the value:
 *   1. Type/paste any URL or site path (e.g. /uploads/photo.jpg)
 *   2. Click "Upload" — POSTs the file to /api/admin/upload, which resizes
 *      it with sharp and stores it under public/uploads/.
 *
 * Shows a live preview thumbnail + a clear button. No media library, no
 * folders, no database rows — just files on disk.
 */
export function UploadField({
  label,
  value,
  onChange,
  error,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string;
  hint?: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const handleFile = async (file: File) => {
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/admin/upload", { method: "POST", body });
      const data = await res.json();
      if (data.ok && data.url) {
        onChange(data.url);
      } else {
        alert(data.error || "Upload failed");
      }
    } catch {
      alert("Upload failed — network error");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div>
      <AdminLabel>{label}</AdminLabel>
      <div className="flex items-center gap-2">
        <div className="w-12 h-12 rounded-lg overflow-hidden bg-[var(--admin-border-soft,#F1F5F9)] border border-[var(--admin-border-color,#E2E8F0)] flex items-center justify-center flex-shrink-0">
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="Preview" className="w-full h-full object-cover" />
          ) : (
            <ImagePlus size={16} className="text-[var(--admin-muted-color,#64748B)]" />
          )}
        </div>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="/uploads/... or https://..."
          aria-invalid={error ? true : undefined}
          className={`flex-1 px-3 py-2 text-[14px] rounded-lg border bg-white font-mono ${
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
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--admin-border-color,#E2E8F0)] bg-white hover:bg-[var(--admin-bg-soft,#F8FAFC)] text-[13px] font-medium text-[var(--admin-text-color,#0F172A)] disabled:opacity-60"
        >
          {uploading ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}
          {uploading ? "Uploading..." : "Upload"}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleFile(f);
          }}
        />
      </div>
      {error && <p role="alert" className="mt-1.5 text-[12px] font-medium text-[var(--admin-danger,#EF4444)]">{error}</p>}
      {hint && !error && <p className="mt-1.5 text-[12px] text-[var(--admin-muted-color,#64748B)]">{hint}</p>}
    </div>
  );
}
