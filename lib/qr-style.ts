/**
 * Per-card QR code style: dot colour, background colour and the centre icon's
 * shape and size.
 *
 * Pure (no server or browser APIs): the QR generator, the API and the admin QR
 * editor all share these rules, so what the editor previews is exactly what the
 * download contains.
 *
 * A QR code is only reliable when it is DARK dots on a LIGHT background with
 * enough contrast — inverted or low-contrast codes fail in many scanners. So a
 * colour pair that breaks that rule is never accepted: the editor shows why and
 * the server falls back to the default colours.
 */

export type QrIconShape = "circle" | "rounded" | "none";
export type QrIconSize = "small" | "medium" | "large";
export type QrStyle = { fg: string; bg: string; shape: QrIconShape; size: QrIconSize };

export const DEFAULT_QR_STYLE: QrStyle = { fg: "#0f0c0a", bg: "#ffffff", shape: "circle", size: "medium" };

export const QR_SHAPES: { value: QrIconShape; label: string }[] = [
  { value: "circle", label: "Round" },
  { value: "rounded", label: "Rounded square" },
  { value: "none", label: "No icon" },
];

export const QR_SIZES: { value: QrIconSize; label: string }[] = [
  { value: "small", label: "Small" },
  { value: "medium", label: "Medium" },
  { value: "large", label: "Large" },
];

/** Scanners need at least this much light/dark difference between dots and background. */
export const MIN_QR_CONTRAST = 3;

/** "#abc" or "#aabbcc" (any case) → "#aabbcc"; anything else (names, alpha colours) → null. */
export function normalizeHex(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!m) return null;
  const d = m[1].toLowerCase();
  return `#${d.length === 3 ? d.replace(/./g, (c) => c + c) : d}`;
}

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

/** WCAG contrast ratio, 1 (identical) … 21 (black on white). Both must be valid hex colours. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Why this colour pair would not scan reliably, or null when it is fine. */
export function qrColorsProblem(fg: string, bg: string): string | null {
  if (luminance(fg) >= luminance(bg)) {
    return "The QR color must be darker than the background — light dots on a dark background often do not scan.";
  }
  const ratio = contrastRatio(fg, bg);
  if (ratio < MIN_QR_CONTRAST) {
    return `These colors are too close (contrast ${ratio.toFixed(1)}:1, at least ${MIN_QR_CONTRAST}:1 is needed). Pick a darker QR color or a lighter background.`;
  }
  return null;
}

export function isDefaultQrStyle(s: QrStyle): boolean {
  return (
    s.fg === DEFAULT_QR_STYLE.fg &&
    s.bg === DEFAULT_QR_STYLE.bg &&
    s.shape === DEFAULT_QR_STYLE.shape &&
    s.size === DEFAULT_QR_STYLE.size
  );
}

/**
 * Any input (stored JSON text, an object, null) → a complete, safe style. Each
 * invalid piece falls back to its default; a colour pair that would not scan
 * falls back to the default colours as a pair.
 */
export function resolveQrStyle(raw: unknown): QrStyle {
  let obj: unknown = raw;
  if (typeof raw === "string") {
    try {
      obj = raw.trim() ? JSON.parse(raw) : null;
    } catch {
      obj = null;
    }
  }
  const o = obj && typeof obj === "object" && !Array.isArray(obj) ? (obj as Record<string, unknown>) : {};

  let fg = normalizeHex(o.fg) ?? DEFAULT_QR_STYLE.fg;
  let bg = normalizeHex(o.bg) ?? DEFAULT_QR_STYLE.bg;
  if (qrColorsProblem(fg, bg)) {
    fg = DEFAULT_QR_STYLE.fg;
    bg = DEFAULT_QR_STYLE.bg;
  }
  const shape = QR_SHAPES.find((s) => s.value === o.shape)?.value ?? DEFAULT_QR_STYLE.shape;
  const size = QR_SIZES.find((s) => s.value === o.size)?.value ?? DEFAULT_QR_STYLE.size;
  return { fg, bg, shape, size };
}

/** The JSON text stored on the card, or null when the style is the plain default (nothing to store). */
export function normalizeQrStyle(raw: unknown): string | null {
  const style = resolveQrStyle(raw);
  return isDefaultQrStyle(style) ? null : JSON.stringify(style);
}

/** The editor's form value for a style: "" for the default, otherwise its JSON text. */
export function qrStyleToRaw(style: QrStyle): string {
  return isDefaultQrStyle(style) ? "" : JSON.stringify(style);
}
