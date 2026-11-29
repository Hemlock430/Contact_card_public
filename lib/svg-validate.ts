/**
 * SVG upload safety + rasterizing.
 *
 * An SVG is a text document that can carry <script>, event handlers and links
 * to other files, so it is never stored as the admin sent it. cleanSvg():
 *   • removes comments and the (unneeded) DOCTYPE,
 *   • REJECTS the file (it does not try to "repair" it) if it contains anything
 *     that can run code or fetch something from outside the file — scripts,
 *     foreignObject, animation elements, on* handlers, javascript: links,
 *     external href / url() targets, @import, entities, processing instructions,
 *   • checks the final text again with sharp (libvips/librsvg) so it must be a
 *     real, drawable SVG with a size.
 * Only the cleaned text is stored. The /uploads route additionally serves SVG
 * with a locked-down Content-Security-Policy, and every place that embeds an
 * image into something else (QR code, vCard) turns the SVG into a PNG first.
 */

import sharp from "sharp";

export const SVG_MIME = "image/svg+xml";
export const SVG_UPLOAD_MAX_BYTES = 2 * 1024 * 1024;

export type SvgCheck = { ok: true; svg: string } | { ok: false; error: string };

const BAD_ELEMENTS = new RegExp(
  "<\\s*/?\\s*(?:[A-Za-z_][\\w.-]*:)?(?:" +
    [
      "script",
      "foreignObject",
      "iframe",
      "frame",
      "frameset",
      "object",
      "embed",
      "applet",
      "audio",
      "video",
      "source",
      "track",
      "canvas",
      "html",
      "head",
      "body",
      "link",
      "meta",
      "base",
      "form",
      "input",
      "button",
      "textarea",
      "select",
      "option",
      "dialog",
      "template",
      "noscript",
      "noembed",
      "xmp",
      "plaintext",
      "portal",
      "animate[A-Za-z]*",
      "set",
      "discard",
      "handler",
      "listener",
      "mpath",
    ].join("|") +
    ")(?![\\w.-])",
  "i"
);

const RASTER_DATA_URI = /^data:image\/(?:png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]*$/i;

const FAIL_GENERIC = "This SVG could not be used. Export it again as a plain SVG (no scripts, no links to other files).";

function codePoint(n: number): string {
  try {
    return Number.isFinite(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
  } catch {
    return "";
  }
}

/** Decodes XML character references so "&#106;avascript:" cannot hide a scheme. */
function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);?/gi, (_, h: string) => codePoint(parseInt(h, 16)))
    .replace(/&#(\d+);?/g, (_, d: string) => codePoint(parseInt(d, 10)))
    .replace(/&colon;/gi, ":")
    .replace(/&tab;/gi, "\t")
    .replace(/&newline;/gi, "\n")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

/** A link target is fine only if it points INSIDE the file (#id) or is an embedded PNG/JPEG/GIF/WebP. */
function isLocalReference(value: string): boolean {
  const v = decodeEntities(value).replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return v.startsWith("#") || RASTER_DATA_URI.test(v);
}

export function cleanSvg(raw: Buffer): Promise<SvgCheck> {
  return cleanSvgInner(raw).catch(() => ({ ok: false as const, error: FAIL_GENERIC }));
}

async function cleanSvgInner(raw: Buffer): Promise<SvgCheck> {
  if (raw.length === 0) return { ok: false, error: "The file is empty" };
  if (raw.includes(0)) return { ok: false, error: "The SVG must be a plain UTF-8 text file" };

  let text = raw.toString("utf8");
  if (text.includes("�")) return { ok: false, error: "The SVG must be a plain UTF-8 text file" };
  text = text.replace(/^﻿/, "");

  // Normalize: drop the XML declaration, comments and a simple DOCTYPE. Everything
  // below is checked on what is left — that is exactly what gets stored.
  // (needs whitespace after "xml" so that <?xml-stylesheet …?> is NOT mistaken for the declaration)
  let body = text.replace(/^\s*<\?xml(?=[\s?])[^>]*\?>/i, "");
  body = body.replace(/<!--[\s\S]*?-->/g, "").replace(/<!DOCTYPE[^>[]*>/gi, "").trim();

  if (!/^<svg[\s>/]/.test(body)) return { ok: false, error: "The file is not an SVG image" };
  if (body.includes("<?")) return { ok: false, error: "This SVG contains processing instructions, which are not allowed" };
  if (/<!(?!\[CDATA\[)/.test(body)) return { ok: false, error: "This SVG contains a DOCTYPE/entity declaration, which is not allowed" };
  if (BAD_ELEMENTS.test(body)) {
    return { ok: false, error: "This SVG contains scripts, animation or embedded web content, which is not allowed" };
  }
  if (/[\s"'/;]on[a-z]+\s*=/i.test(body)) {
    return { ok: false, error: "This SVG contains event handlers (onclick, onload, …), which are not allowed" };
  }
  if (/xml:base\s*=/i.test(body)) return { ok: false, error: FAIL_GENERIC };

  const decoded = decodeEntities(body);
  const squashed =decoded.replace(/[\s\u0000-\u001f\u007f]+/g, "").toLowerCase();
  if (/(?:javascript|vbscript|livescript):|data:(?:text|application)\/|data:image\/svg/.test(squashed)) {
    return { ok: false, error: "This SVG contains script links, which are not allowed" };
  }
  if (/@import|expression\(|behavior:|-moz-binding|-o-link/.test(squashed)) {
    return { ok: false, error: "This SVG contains unsafe style rules, which are not allowed" };
  }

  // Every href / xlink:href must stay inside the file.
  const hrefRe = /(?:^|[\s"'/;])(?:[A-Za-z_][\w.-]*:)?href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/gi;
  for (const m of body.matchAll(hrefRe)) {
    if (!isLocalReference(m[1] ?? m[2] ?? m[3] ?? "")) {
      return { ok: false, error: "This SVG links to another file or website. Embed the artwork instead of linking to it." };
    }
  }
  // Same for url(...) in attributes and CSS (fill="url(#gradient)" is fine).
  for (const m of decoded.matchAll(/url\(\s*(["']?)([\s\S]*?)\1\s*\)/gi)) {
    if (!isLocalReference(m[2])) {
      return { ok: false, error: "This SVG references an outside file or website, which is not allowed" };
    }
  }

  // Must be a real drawable SVG with a size (librsvg parses it as strict XML).
  const buf = Buffer.from(body, "utf8");
  let meta: { format?: string; width?: number; height?: number };
  try {
    meta = await sharp(buf, { failOn: "error" }).metadata();
  } catch {
    return { ok: false, error: "The SVG file is damaged or not valid SVG" };
  }
  if (meta.format !== "svg" || !meta.width || !meta.height) {
    return { ok: false, error: "The SVG needs a size (a width/height or a viewBox)" };
  }

  return { ok: true, svg: body };
}

/**
 * Draws an SVG into a PNG that fits inside size×size (sharp renders vector
 * input at the density needed for the target size, so it stays sharp).
 */
export async function svgToPng(svg: Buffer, size: number): Promise<Buffer> {
  const meta = await sharp(svg, { failOn: "error" }).metadata();
  const longest = Math.max(meta.width || 1, meta.height || 1);
  const density = Math.min(1200, Math.max(72, Math.ceil((72 * size) / longest)));
  return sharp(svg, { failOn: "error", density })
    .resize(size, size, { fit: "inside", withoutEnlargement: false })
    .png()
    .toBuffer();
}
