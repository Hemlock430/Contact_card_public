import QRCode from "qrcode";
import { existsSync } from "fs";
import path from "path";
import { db } from "@/lib/db";
import { getStoredImage } from "@/lib/stored-images";
import { svgToPng } from "@/lib/svg-validate";
import { buildInlineSvgLogo } from "@/lib/svg-embed";
import { resolveQrStyle } from "@/lib/qr-style";

/** Fallback only: an SVG icon that can't be inlined as vector is drawn to a PNG this many pixels wide. */
const QR_ICON_SVG_PX = 256;

async function loadLogoFromPath(logoPath: string): Promise<{ buffer: Buffer; mime: string } | null> {
  // SSRF hardening: reject all remote URLs; logos must be local files.
  if (logoPath.startsWith("http://") || logoPath.startsWith("https://")) {
    return null;
  }
  const relPath = logoPath.replace(/^\//, "");

  // Runtime uploads live in storage/uploads (the upload API returns
  // "/uploads/<file>" and /uploads/[...path] serves them from there), while
  // bundled assets live in public/. "/uploads/<file>" is looked up in both,
  // every other path only under public/. Both roots are resolved and checked
  // so "../" cannot escape them.
  // Uploaded images live in the database first.
  if (relPath.startsWith("uploads/")) {
    const stored = await getStoredImage(relPath.slice("uploads/".length));
    if (stored) {
      let buffer = stored.data;
      let mime = stored.contentType;
      // An SVG is handed back as-is: generateContactCardQrSvg embeds it as real vector shapes
      // (or, if that isn't possible, draws it to a PNG itself).
      if (mime === "image/svg+xml") return { buffer, mime };
      if (buffer.length > 48 * 1024) {
        try {
          const sharp = (await import("sharp")).default;
          buffer = await sharp(buffer, { failOn: "error" }).resize(128, 128, { fit: "inside" }).png().toBuffer();
          mime = "image/png";
        } catch {
          /* fall through with the original bytes */
        }
      }
      return { buffer, mime };
    }
  }

  const publicDir = path.resolve(process.cwd(), "public");
  const storageDir = path.resolve(process.cwd(), "storage", "uploads");
  const candidates: string[] = [];
  if (relPath.startsWith("uploads/")) {
    const name = relPath.slice("uploads/".length);
    if (name.includes("/") || name.includes("\\") || name.includes("..")) return null;
    candidates.push(path.resolve(storageDir, name));
    candidates.push(path.resolve(publicDir, relPath));
  } else {
    candidates.push(path.resolve(publicDir, relPath));
  }

  for (const localPath of candidates) {
    const root = localPath.startsWith(storageDir + path.sep)
      ? storageDir
      : localPath.startsWith(publicDir + path.sep)
      ? publicDir
      : null;
    if (!root) return null;
    if (!existsSync(localPath)) continue;
    try {
      const { readFile } = await import("fs/promises");
      let buffer: Buffer = await readFile(localPath);
      const ext = path.extname(localPath).toLowerCase();
      let mime =
        ext === ".svg"
          ? "image/svg+xml"
          : ext === ".jpg" || ext === ".jpeg"
          ? "image/jpeg"
          : ext === ".webp"
          ? "image/webp"
          : "image/png";
      // The icon is drawn at about a tenth of the QR size, so a small copy is
      // enough. Embedding the upload at its stored size (up to 1200 px, often
      // several hundred KB) would bloat every QR SVG — and the public card
      // page renders one. (An SVG stays vector: see generateContactCardQrSvg.)
      if (mime !== "image/svg+xml" && buffer.length > 48 * 1024) {
        const sharp = (await import("sharp")).default;
        buffer = await sharp(buffer, { failOn: "error" })
          .resize(128, 128, { fit: "inside" })
          .png()
          .toBuffer();
        mime = "image/png";
      }
      return { buffer, mime };
    } catch {
      /* try the next candidate */
    }
  }
  return null;
}

export async function generateContactCardQrSvg(params: {
  code: string;
  sharerId: string;
  teamName: string;
  qrCenterIconUrl?: string | null;
  studioLogoUrl?: string | null;
  /** QR colours + icon shape/size: a QrStyle, its stored JSON text, or null for the default look. */
  style?: unknown;
}): Promise<string> {
  const style = resolveQrStyle(params.style);
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");

  const underscoreIdx = params.code.lastIndexOf("_");
  const shortSuffix = underscoreIdx >= 0 ? params.code.substring(underscoreIdx + 1) : params.code;
  const firstName = (params.teamName || "").split(/\s+/)[0] || "";
  const nameSlug = firstName.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12) || "vc";
  const shortQrUrl = `${siteUrl}/q/${nameSlug}/${shortSuffix}`;
  const longQrUrl = `${siteUrl}/contact/${params.code}?sharer_id=${params.sharerId}`;
  const qrUrl = /^[a-f0-9]{8}$/i.test(shortSuffix) ? shortQrUrl : longQrUrl;

  // A bigger centre icon hides more dots, so it gets a stronger error-correction level (Q recovers
  // up to 25 % of the code instead of M's 15 %) to keep the QR easy to scan.
  const qrSvg = await QRCode.toString(qrUrl, {
    type: "svg",
    errorCorrectionLevel: style.shape !== "none" && style.size === "large" ? "Q" : "M",
    margin: 1,
    width: 480,
    color: {
      dark: style.fg,
      light: style.bg,
    },
  });

  // "No icon": the plain QR code, nothing drawn in the middle.
  if (style.shape === "none") return qrSvg;

  // 4-tier logo fallback:
  // (1) Per-team qrCenterIconUrl
  // (2) Global studioLogoUrl
  // (3) Bundled /img/logo/v-chitra-logo.png
  // (4) Circular "V" badge
  let logoBuffer: Buffer | null = null;
  let logoMime = "image/png";

  if (params.qrCenterIconUrl) {
    const result = await loadLogoFromPath(params.qrCenterIconUrl);
    if (result) {
      logoBuffer = result.buffer;
      logoMime = result.mime;
    }
  }

  if (!logoBuffer) {
    let globalLogo = params.studioLogoUrl ?? null;
    if (!globalLogo) {
      try {
        const settings = await db.siteSettings.findUnique({
          where: { id: "default" },
          select: { studioLogoUrl: true },
        });
        globalLogo = settings?.studioLogoUrl ?? null;
      } catch {
        /* ignore */
      }
    }
    if (globalLogo) {
      const result = await loadLogoFromPath(globalLogo);
      if (result) {
        logoBuffer = result.buffer;
        logoMime = result.mime;
      }
    }
  }

  if (!logoBuffer) {
    const bundledLogoPath = path.join(process.cwd(), "public", "img", "logo", "v-chitra-logo.png");
    if (existsSync(bundledLogoPath)) {
      try {
        const { readFile } = await import("fs/promises");
        logoBuffer = await readFile(bundledLogoPath);
        logoMime = "image/png";
      } catch {
        /* fall through to text fallback */
      }
    }
  }

  const vbMatch = qrSvg.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
  const vbSize = vbMatch ? parseFloat(vbMatch[1]) : 33;
  const cx = Number((vbSize / 2).toFixed(3));
  const cy = Number((vbSize / 2).toFixed(3));
  const iconScale = style.size === "small" ? 0.8 : style.size === "large" ? 1.25 : 1;
  const haloRadius = Number((vbSize * 0.125 * iconScale).toFixed(3));
  const logoRadius = Number((vbSize * 0.105 * iconScale).toFixed(3));
  const logoX = Number((cx - logoRadius).toFixed(3));
  const logoY = Number((cy - logoRadius).toFixed(3));
  const logoDim = Number((logoRadius * 2).toFixed(3));
  const fallbackFontSize = Number((logoRadius * 1.15).toFixed(3));

  let defsTag = "";
  let logoImageTag = "";

  // An SVG icon goes into the QR as REAL vector shapes, so the downloaded file keeps a true SVG
  // icon. If it can't be inlined safely, a PNG drawing of it is used instead.
  let vectorLogo: string | null = null;
  if (logoBuffer && logoMime === "image/svg+xml") {
    vectorLogo = await buildInlineSvgLogo(logoBuffer.toString("utf8"), { x: logoX, y: logoY, size: logoDim });
    if (!vectorLogo) {
      try {
        logoBuffer = await svgToPng(logoBuffer, QR_ICON_SVG_PX);
        logoMime = "image/png";
      } catch {
        logoBuffer = null; // unreadable SVG: show the "V" badge
      }
    }
  }

  // Round icon (a circle) or rounded square: the white/background "halo" behind the icon, the
  // shape the icon is cut to, and the "V" badge used when there is no logo at all.
  const rounded = style.shape === "rounded";
  const haloCorner = Number((haloRadius * 0.3).toFixed(3));
  const logoCorner = Number((logoRadius * 0.3).toFixed(3));
  const clipShape = rounded
    ? `<rect x="${logoX}" y="${logoY}" width="${logoDim}" height="${logoDim}" rx="${logoCorner}" />`
    : `<circle cx="${cx}" cy="${cy}" r="${logoRadius}" />`;
  const haloTag = rounded
    ? `<rect x="${Number((cx - haloRadius).toFixed(3))}" y="${Number((cy - haloRadius).toFixed(3))}" width="${Number((haloRadius * 2).toFixed(3))}" height="${Number((haloRadius * 2).toFixed(3))}" rx="${haloCorner}" fill="${style.bg}" />`
    : `<circle cx="${cx}" cy="${cy}" r="${haloRadius}" fill="${style.bg}" />`;
  const badgeShape = rounded
    ? `<rect x="${logoX}" y="${logoY}" width="${logoDim}" height="${logoDim}" rx="${logoCorner}" fill="#7b3f6e" />`
    : `<circle cx="${cx}" cy="${cy}" r="${logoRadius}" fill="#7b3f6e" />`;

  const clipDef = `<defs><clipPath id="qr-center-logo-clip">${clipShape}</clipPath></defs>`;
  if (vectorLogo) {
    defsTag = clipDef;
    logoImageTag = `<g clip-path="url(#qr-center-logo-clip)">${vectorLogo}</g>`;
  } else if (logoBuffer && logoMime !== "image/svg+xml") {
    // A picture icon (PNG/JPEG). Written the way design tools read it: the older xlink:href (Illustrator
    // ignores a bare href), an exact x/y/width/height that already crops the picture to the square (it
    // ignores preserveAspectRatio), and the clip on a group around the picture (not on the picture).
    let w = logoDim;
    let h = logoDim;
    try {
      const sharp = (await import("sharp")).default;
      if (logoMime === "image/webp") {
        logoBuffer = await sharp(logoBuffer).png().toBuffer(); // PNG/JPEG are the formats every editor opens
        logoMime = "image/png";
      }
      const meta = await sharp(logoBuffer).metadata();
      const iw = meta.width || 0;
      const ih = meta.height || 0;
      if (iw > 0 && ih > 0) {
        const cover = logoDim / Math.min(iw, ih); // fill the square, centred, overflow clipped
        w = iw * cover;
        h = ih * cover;
      }
    } catch {
      /* unreadable size: show it as a square */
    }
    const px = Number((logoX + (logoDim - w) / 2).toFixed(3));
    const py = Number((logoY + (logoDim - h) / 2).toFixed(3));
    defsTag = clipDef;
    logoImageTag = `<g clip-path="url(#qr-center-logo-clip)"><image xlink:href="data:${logoMime};base64,${logoBuffer.toString("base64")}" x="${px}" y="${py}" width="${Number(w.toFixed(3))}" height="${Number(h.toFixed(3))}" /></g>`;
  } else {
    // (dy instead of dominant-baseline: design tools ignore dominant-baseline and would draw the V too high)
    logoImageTag = `${badgeShape}
      <text x="${cx}" y="${cy}" dy="0.35em" font-family="Poppins, system-ui, sans-serif" font-size="${fallbackFontSize}" font-weight="600" fill="#ffffff" text-anchor="middle">V</text>`;
  }

  const overlaySvg = `
    ${defsTag}
    ${haloTag}
    ${logoImageTag}
  </svg>`;

  // xlink is declared once on the root: the picture icon and any <use> inside an inlined SVG icon use
  // xlink:href, the form Illustrator reads.
  const qrDoc = /xmlns:xlink=/.test(qrSvg)
    ? qrSvg
    : qrSvg.replace(/<svg\b/, () => '<svg xmlns:xlink="http://www.w3.org/1999/xlink"');

  // Function form on purpose: an inlined SVG logo may contain "$" characters, which a plain
  // replacement string would treat as special patterns ($&, $', $$).
  return qrDoc.replace(/<\/svg>\s*$/, () => overlaySvg);
}

/** The QR code as a PNG picture, size × size pixels (the SVG is drawn sharply at that size). */
export async function renderQrPng(svg: string, size: number): Promise<Buffer> {
  const px = Math.min(2048, Math.max(128, Math.round(size) || 1024));
  return svgToPng(Buffer.from(svg, "utf8"), px);
}
