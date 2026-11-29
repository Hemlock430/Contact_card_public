"use client";

/**
 * QR code editor for a contact card: dot color, background color, centre icon
 * shape and size, with a LIVE picture of the result (used inside the QR window,
 * components/admin/QrEditorModal.tsx).
 *
 * The preview is the real QR drawn by the server (POST /api/admin/contact-cards/
 * qr-preview) from the values currently on screen — nothing is saved until
 * "Save QR" is pressed — so what you see is exactly what the download contains.
 *
 * The form value is plain text: "" for the default look, otherwise the style as
 * JSON (see lib/qr-style.ts). A color pair that scanners could not read (light dots,
 * or too little contrast) is explained and never accepted.
 */

import { useEffect, useRef, useState } from "react";
import { Download, Loader2, QrCode, RotateCcw } from "lucide-react";
import { AdminButton } from "@/components/admin/ui";
import {
  DEFAULT_QR_STYLE,
  QR_SHAPES,
  QR_SIZES,
  normalizeHex,
  qrColorsProblem,
  qrStyleToRaw,
  resolveQrStyle,
  type QrStyle,
} from "@/lib/qr-style";

const PREVIEW_URL = "/api/admin/contact-cards/qr-preview";
const PNG_SIZES = [512, 1024, 2048];

const FIELD =
  "px-3 py-2 text-[14px] rounded-lg border bg-white font-mono text-[var(--admin-text-color,#0F172A)] border-[var(--admin-border-color,#E2E8F0)] focus:outline-none focus:ring-2 focus:ring-[var(--admin-primary,#003CBE)]/12 focus:border-[var(--admin-primary,#003CBE)]/40";
const LABEL = "block mb-1.5 text-[13px] font-medium text-[var(--admin-text-color,#0F172A)]";

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <div>
      <span className={LABEL}>{label}</span>
      <div
        role="radiogroup"
        aria-label={label}
        className={`inline-flex flex-wrap rounded-lg border border-[var(--admin-border-color,#E2E8F0)] bg-white p-0.5 ${disabled ? "opacity-50" : ""}`}
      >
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
              value === o.value
                ? "bg-[var(--admin-primary,#003CBE)] text-white"
                : "text-[var(--admin-muted-color,#64748B)] hover:bg-[var(--admin-border-soft,#F1F5F9)] hover:text-[var(--admin-text-color,#0F172A)]"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function QrStyleEditor({
  value,
  onChange,
  cardId,
  cardCode,
  cardName,
  iconUrl,
}: {
  value: string;
  onChange: (next: string) => void;
  /** The card being edited (its real QR is previewed). null = a new card: a sample QR is drawn. */
  cardId: string | null;
  cardCode?: string;
  /** The name typed in the form (only matters for a new card's sample QR). */
  cardName: string;
  /** The QR centre icon currently chosen in the form (unsaved changes included). */
  iconUrl: string;
}) {
  const [style, setStyle] = useState<QrStyle>(() => resolveQrStyle(value));
  const [fgText, setFgText] = useState(style.fg);
  const [bgText, setBgText] = useState(style.bg);
  const [problem, setProblem] = useState<string | null>(null);
  const lastEmitted = useRef(value || "");

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [previewError, setPreviewError] = useState("");
  const [pngSize, setPngSize] = useState(1024);
  const [busy, setBusy] = useState<"png" | "svg" | null>(null);
  const [downloadError, setDownloadError] = useState("");

  // The form can change the value from outside (another card, reset, default template). Re-read it,
  // but never for our own edits.
  useEffect(() => {
    if ((value || "") !== lastEmitted.current) {
      lastEmitted.current = value || "";
      const next = resolveQrStyle(value);
      setStyle(next);
      setFgText(next.fg);
      setBgText(next.bg);
      setProblem(null);
    }
  }, [value]);

  function commit(next: QrStyle) {
    setStyle(next);
    const raw = qrStyleToRaw(next);
    lastEmitted.current = raw;
    onChange(raw);
  }

  function setColor(which: "fg" | "bg", text: string) {
    if (which === "fg") setFgText(text);
    else setBgText(text);
    const hex = normalizeHex(text);
    if (!hex) {
      setProblem(text.trim() ? "Use a hex color like #0f0c0a." : null);
      return;
    }
    const next = { ...style, [which]: hex };
    const p = qrColorsProblem(next.fg, next.bg);
    setProblem(p);
    if (!p) commit(next);
  }

  function reset() {
    setFgText(DEFAULT_QR_STYLE.fg);
    setBgText(DEFAULT_QR_STYLE.bg);
    setProblem(null);
    commit({ ...DEFAULT_QR_STYLE });
  }

  const raw = qrStyleToRaw(style);
  // For a saved card the real code is encoded, so typing in the name box must not redraw it.
  const nameForSample = cardId ? "" : cardName;

  // Live preview: redraw (debounced) whenever the style, icon or card changes.
  useEffect(() => {
    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      setPreviewError("");
      try {
        const res = await fetch(PREVIEW_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cardId, name: nameForSample, qrCenterIconUrl: iconUrl, qrStyleRaw: raw, format: "png", size: 640 }),
          signal: ctrl.signal,
        });
        if (!res.ok) throw new Error("preview failed");
        const url = URL.createObjectURL(await res.blob());
        setPreviewUrl((old) => {
          if (old) URL.revokeObjectURL(old);
          return url;
        });
        setLoading(false);
      } catch {
        if (ctrl.signal.aborted) return;
        setPreviewError("Could not draw the preview. Check your connection and try again.");
        setLoading(false);
      }
    }, 350);
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [raw, iconUrl, cardId, nameForSample]);

  // Free the last preview picture when the editor closes.
  const lastUrl = useRef<string | null>(null);
  useEffect(() => {
    lastUrl.current = previewUrl;
  }, [previewUrl]);
  useEffect(
    () => () => {
      if (lastUrl.current) URL.revokeObjectURL(lastUrl.current);
    },
    []
  );

  async function download(format: "png" | "svg") {
    if (!cardId || busy) return;
    setBusy(format);
    setDownloadError("");
    try {
      const res = await fetch(PREVIEW_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cardId, qrCenterIconUrl: iconUrl, qrStyleRaw: raw, format, size: pngSize }),
      });
      if (!res.ok) throw new Error("download failed");
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `contact-card-${cardCode || "qr"}.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch {
      setDownloadError("The download failed. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  const colorBox = (which: "fg" | "bg", label: string, text: string) => (
    <div>
      <label className={LABEL} htmlFor={`qr-${which}-text`}>{label}</label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label} picker`}
          value={style[which]}
          onChange={(e) => setColor(which, e.target.value)}
          className="h-10 w-12 flex-shrink-0 cursor-pointer rounded-lg border border-[var(--admin-border-color,#E2E8F0)]"
        />
        <input
          id={`qr-${which}-text`}
          type="text"
          value={text}
          onChange={(e) => setColor(which, e.target.value)}
          maxLength={7}
          spellCheck={false}
          className={`${FIELD} w-full min-w-0`}
        />
      </div>
    </div>
  );

  return (
    <div className="grid gap-5 md:grid-cols-[260px_1fr]">
      <div className="flex flex-col items-center gap-2">
        <div className="relative flex aspect-square w-[260px] max-w-full items-center justify-center rounded-xl border border-[var(--admin-border-color,#E2E8F0)] bg-white p-2">
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previewUrl} alt="QR code preview" className="h-full w-full object-contain" />
          ) : (
            <QrCode size={48} className="text-[var(--admin-muted-color,#64748B)]" />
          )}
          {loading && (
            <span className="absolute right-2 top-2 rounded-full bg-white/90 p-1.5 shadow" aria-label="Drawing the preview">
              <Loader2 size={16} className="animate-spin text-[var(--admin-primary,#003CBE)]" />
            </span>
          )}
        </div>
        <p className="text-center text-[12px] text-[var(--admin-muted-color,#64748B)]">
          {cardId ? "Live preview of this card's QR code" : "Sample preview — the real QR is made when you save the card"}
        </p>
        {previewError && (
          <p role="alert" className="text-center text-[12px] font-medium text-[var(--admin-danger,#EF4444)]">
            {previewError}
          </p>
        )}
      </div>

      <div className="min-w-0 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          {colorBox("fg", "QR color (dots)", fgText)}
          {colorBox("bg", "Background color", bgText)}
        </div>
        {problem && (
          <p role="alert" className="text-[12px] font-medium text-[var(--admin-danger,#EF4444)]">
            {problem}
          </p>
        )}

        <Segmented
          label="Center icon shape"
          value={style.shape}
          options={QR_SHAPES}
          onChange={(shape) => commit({ ...style, shape })}
        />
        <Segmented
          label="Center icon size"
          value={style.size}
          options={QR_SIZES}
          disabled={style.shape === "none"}
          onChange={(size) => commit({ ...style, size })}
        />
        <p className="text-[12px] text-[var(--admin-muted-color,#64748B)]">
          A larger icon covers more of the code, so the QR is drawn with extra error correction to keep it scannable. Keep dark
          dots on a light background for the best scanning. The downloads use what you see here, even before you save.
        </p>

        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--admin-border-color,#E2E8F0)] pt-4">
          <AdminButton variant="ghost" onClick={reset} disabled={raw === ""}>
            <RotateCcw size={14} /> Reset to default
          </AdminButton>
          <span className="hidden sm:block sm:flex-1" />
          <select
            aria-label="PNG size"
            value={pngSize}
            onChange={(e) => setPngSize(Number(e.target.value))}
            disabled={!cardId}
            className="rounded-lg border border-[var(--admin-border-color,#E2E8F0)] bg-white px-2.5 py-2 text-[13px] disabled:opacity-50"
          >
            {PNG_SIZES.map((s) => (
              <option key={s} value={s}>
                {s} × {s} px
              </option>
            ))}
          </select>
          <AdminButton variant="outline" onClick={() => void download("png")} loading={busy === "png"} disabled={!cardId}>
            <Download size={14} /> Download PNG
          </AdminButton>
          <AdminButton variant="outline" onClick={() => void download("svg")} loading={busy === "svg"} disabled={!cardId}>
            <Download size={14} /> Download SVG
          </AdminButton>
        </div>
        {!cardId && (
          <p className="text-[12px] text-[var(--admin-muted-color,#64748B)]">Save the card first, then you can download its QR code here.</p>
        )}
        {downloadError && (
          <p role="alert" className="text-[12px] font-medium text-[var(--admin-danger,#EF4444)]">
            {downloadError}
          </p>
        )}
      </div>
    </div>
  );
}
