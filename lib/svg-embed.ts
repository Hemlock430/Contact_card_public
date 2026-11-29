import { cleanSvg } from "@/lib/svg-validate";

/**
 * Puts an uploaded SVG logo INSIDE another SVG (the QR code) as real vector
 * shapes, so the downloaded QR file keeps a true SVG icon (editable in
 * Illustrator / Inkscape / Figma, sharp at any print size).
 *
 * The logo is re-checked with cleanSvg() first, so only a file that passed the
 * upload rules is ever inlined. Because it now shares one document with the QR
 * modules, two things must not leak between them:
 *   • ids   — every id (and each url(#…) / href="#…" pointing at it) gets a
 *             "qrc-" prefix so a logo gradient called "a" cannot clash.
 *   • CSS   — a <style> block would restyle the QR paths too. Simple class rules
 *             (".cls-1{fill:#fff}", what Illustrator exports) are copied into
 *             each element's own style="" and the <style> is dropped. Anything
 *             fancier (type/id selectors, @rules) is not inlined.
 * Returns null whenever the logo can't be inlined safely; the caller then falls
 * back to a PNG drawing of it, so a QR code is always produced.
 */

const ID_PREFIX = "qrc-";
const TAG_RE = /<([A-Za-z][\w:.-]*)(\s[^<>]*?)?(\/?)>/g;
const ROOT_RE = /^<svg((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*>/;
const ATTR_RE = /^\s*([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/;

/** Root attributes that describe the old standalone document, not its look. */
const DROPPED_ROOT_ATTRS = new Set([
  "x",
  "y",
  "width",
  "height",
  "viewbox",
  "preserveaspectratio",
  "id",
  "class",
  "xmlns",
  "version",
  "baseprofile",
  "enable-background",
]);

function parseAttrs(s: string): { name: string; value: string }[] | null {
  const out: { name: string; value: string }[] = [];
  let rest = s;
  while (rest.trim() !== "") {
    const m = ATTR_RE.exec(rest);
    if (!m) return null;
    out.push({ name: m[1], value: m[2] ?? m[3] ?? "" });
    rest = rest.slice(m[0].length);
  }
  return out;
}

const normalizeDecl = (decl: string): string => {
  const d = decl.trim().replace(/;+\s*$/, "");
  return d ? `${d};` : "";
};

/** Replaces class="…" by the matching rules as a style="…" and removes <style>. Null = can't do it safely. */
function flattenClassStyles(svg: string): string | null {
  const blocks = [...svg.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)];
  const hasSelfClosing = /<style\b[^>]*\/>/i.test(svg);
  if (blocks.length === 0 && !hasSelfClosing) return svg;

  const rules = new Map<string, string>();
  for (const block of blocks) {
    const css = block[1]
      .replace(/<!\[CDATA\[/g, "")
      .replace(/\]\]>/g, "")
      .replace(/\/\*[\s\S]*?\*\//g, "");
    if (css.includes("@")) return null;
    let bad = false;
    const leftover = css.replace(/([^{}]+)\{([^{}]*)\}/g, (_m, selectors: string, decl: string) => {
      for (const sel of selectors.split(",")) {
        const cls = /^\.([A-Za-z_][\w-]*)$/.exec(sel.trim());
        if (!cls) {
          bad = true;
          return "";
        }
        rules.set(cls[1], (rules.get(cls[1]) ?? "") + normalizeDecl(decl));
      }
      return "";
    });
    if (bad || leftover.trim() !== "") return null;
  }

  let out = svg.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "").replace(/<style\b[^>]*\/>/gi, "");
  out = out.replace(TAG_RE, (tag: string, name: string, attrs: string | undefined, selfClose: string) => {
    const attrText = attrs ?? "";
    const cm = /\sclass\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(attrText);
    if (!cm) return tag;
    const decls = (cm[1] ?? cm[2] ?? "")
      .split(/\s+/)
      .filter(Boolean)
      .map((c) => rules.get(c) ?? "")
      .join("");
    let rest = attrText.replace(cm[0], () => "");
    if (decls) {
      const escaped = decls.replace(/"/g, "&quot;");
      const sm = /\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(rest);
      if (sm) {
        const existing = sm[1] ?? (sm[2] ?? "").replace(/"/g, "&quot;");
        rest = rest.replace(sm[0], () => ` style="${escaped}${existing}"`);
      } else {
        rest += ` style="${escaped}"`;
      }
    }
    return `<${name}${rest}${selfClose}>`;
  });
  // A class we could not resolve (odd markup) would silently lose its styling.
  return /\sclass\s*=/.test(out) ? null : out;
}

function scopeIds(s: string): string {
  return s
    .replace(/(\sid\s*=\s*)(["'])([^"']*)\2/g, (_m, a: string, q: string, id: string) => `${a}${q}${ID_PREFIX}${id}${q}`)
    .replace(
      /url\(\s*(["']?)#([^)"'\s]+)\1\s*\)/g,
      (_m, q: string, id: string) => `url(${q}#${ID_PREFIX}${id}${q})`
    )
    .replace(
      /((?:xlink:)?href\s*=\s*)(["'])#([^"']*)\2/g,
      (_m, a: string, q: string, id: string) => `${a}${q}#${ID_PREFIX}${id}${q}`
    );
}

/**
 * Returns a nested <svg> element (the logo drawn to fill the given square, cropped
 * like the PNG logo is), or null if this logo can't be inlined.
 */
export async function buildInlineSvgLogo(
  rawSvg: string,
  box: { x: number; y: number; size: number }
): Promise<string | null> {
  try {
    const checked = await cleanSvg(Buffer.from(rawSvg, "utf8"));
    if (!checked.ok) return null;

    let svg = checked.svg
      .replace(/<metadata\b[^>]*>[\s\S]*?<\/metadata>/gi, "")
      .replace(/<(title|desc)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
      .replace(/<(metadata|title|desc)\b[^>]*\/>/gi, "");
    const flat = flattenClassStyles(svg);
    if (flat === null) return null;
    svg = flat;

    const root = ROOT_RE.exec(svg);
    if (!root || !svg.endsWith("</svg>")) return null;
    const attrs = parseAttrs(root[1]);
    if (!attrs) return null;
    const inner = svg.slice(root[0].length, svg.length - "</svg>".length);

    const get = (n: string) => attrs.find((a) => a.name.toLowerCase() === n)?.value;
    let viewBox: string | null = null;
    const vb = /^\s*(-?[\d.]+)[\s,]+(-?[\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*$/.exec(get("viewbox") ?? "");
    if (vb && Number(vb[3]) > 0 && Number(vb[4]) > 0) {
      viewBox = `${vb[1]} ${vb[2]} ${vb[3]} ${vb[4]}`;
    } else {
      const w = /^\s*([\d.]+)(?:px)?\s*$/.exec(get("width") ?? "");
      const h = /^\s*([\d.]+)(?:px)?\s*$/.exec(get("height") ?? "");
      if (w && h && Number(w[1]) > 0 && Number(h[1]) > 0) viewBox = `0 0 ${w[1]} ${h[1]}`;
    }
    if (!viewBox) return null; // no usable size: can't be scaled into the circle

    const kept = attrs
      .filter((a) => !DROPPED_ROOT_ATTRS.has(a.name.toLowerCase()) && !/^on/i.test(a.name))
      .map((a) => ` ${a.name}="${a.value.replace(/"/g, "&quot;")}"`)
      .join("");

    return (
      `<svg x="${box.x}" y="${box.y}" width="${box.size}" height="${box.size}" viewBox="${viewBox}" ` +
      `preserveAspectRatio="xMidYMid slice"${scopeIds(kept)}>${scopeIds(inner)}</svg>`
    );
  } catch {
    return null;
  }
}
