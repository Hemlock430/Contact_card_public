import { cleanSvg } from "@/lib/svg-validate";

/**
 * Puts an uploaded SVG logo INSIDE another SVG (the QR code) as real vector
 * shapes, so the downloaded QR file keeps a true SVG icon (editable in
 * Illustrator / Inkscape / Figma, sharp at any print size).
 *
 * Built for DESIGN TOOLS, not just browsers. Adobe Illustrator in particular
 * ignores nested <svg> elements, so the logo is not nested: it becomes a plain
 * <g transform="translate(…) scale(…)"> that places and scales the artwork, with
 * a clip to the logo's own art board. Only features every editor reads are used.
 *
 * The logo is re-checked with cleanSvg() first, so only a file that passed the
 * upload rules is ever inlined. Because it now shares one document with the QR
 * modules, two things must not leak between them:
 *   • ids   — every id (and each url(#…) / href="#…" pointing at it) gets a
 *             "qrc-" prefix so a logo gradient called "a" cannot clash.
 *   • CSS   — a <style> block would restyle the QR paths too. Simple rules
 *             (".cls-1{…}", "path{…}", "path.a{…}", "#id{…}", "*{…}" — what
 *             Illustrator, Figma and Inkscape export) are copied, in CSS order of
 *             priority, into each matching element's own style="" and the <style>
 *             is dropped. Anything fancier (descendant selectors, pseudo-classes,
 *             @rules) is not inlined.
 * Returns null whenever the logo can't be inlined safely; the caller then falls
 * back to a PNG drawing of it, so a QR code is always produced.
 */

const ID_PREFIX = "qrc-";
const TAG_RE = /<([A-Za-z][\w:.-]*)(\s[^<>]*?)?(\/?)>/g;
const ROOT_RE = /^<svg((?:\s+[^\s=/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*>/;
const ATTR_RE = /^\s*([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/;
const CLASS_ATTR_RE = /\sclass\s*=\s*(?:"([^"]*)"|'([^']*)')/;
const ID_ATTR_RE = /\sid\s*=\s*(?:"([^"]*)"|'([^']*)')/;
const STYLE_ATTR_RE = /\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/;
/** A selector that is only a type / class / id combination: "path", ".a", "path.a.b", "#x", "*". */
const SIMPLE_SELECTOR = /^(\*|[A-Za-z][\w-]*)?((?:\.[A-Za-z_][\w-]*)*)(#[A-Za-z_][\w-]*)?$/;

/** Root attributes that describe the old standalone document (or would clash with the new group). */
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
  "transform",
]);

const round = (n: number) => Number(n.toFixed(6));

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

type Rule = { tag: string | null; classes: string[]; id: string | null; decl: string; spec: number; order: number };

function parseSelector(sel: string): Pick<Rule, "tag" | "classes" | "id" | "spec"> | null {
  const m = SIMPLE_SELECTOR.exec(sel.trim());
  if (!m) return null;
  const tag = m[1] ?? null;
  const classes = m[2] ? m[2].split(".").filter(Boolean) : [];
  const id = m[3] ? m[3].slice(1) : null;
  if (!tag && classes.length === 0 && !id) return null;
  // CSS specificity: id > class > type; "*" counts for nothing.
  return { tag, classes, id, spec: (id ? 100 : 0) + classes.length * 10 + (tag && tag !== "*" ? 1 : 0) };
}

function ruleMatches(rule: Rule, localName: string, classes: string[], id: string | null): boolean {
  if (rule.tag && rule.tag !== "*" && rule.tag !== localName) return false;
  if (rule.id && rule.id !== id) return false;
  return rule.classes.every((c) => classes.includes(c));
}

/**
 * Turns the <style> rules into style="…" on each element they apply to and removes the
 * <style> block(s). Null = the stylesheet is more complicated than this can do safely.
 */
function flattenStyles(svg: string): string | null {
  const blocks = [...svg.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)];
  const hasSelfClosing = /<style\b[^>]*\/>/i.test(svg);
  if (blocks.length === 0 && !hasSelfClosing) return svg;

  const rules: Rule[] = [];
  for (const block of blocks) {
    const css = block[1]
      .replace(/<!\[CDATA\[/g, "")
      .replace(/\]\]>/g, "")
      .replace(/\/\*[\s\S]*?\*\//g, "");
    if (css.includes("@")) return null;
    let bad = false;
    const leftover = css.replace(/([^{}]+)\{([^{}]*)\}/g, (_m, selectors: string, decl: string) => {
      for (const sel of selectors.split(",")) {
        const parsed = parseSelector(sel);
        if (!parsed) {
          bad = true;
          return "";
        }
        rules.push({ ...parsed, decl: normalizeDecl(decl), order: rules.length });
      }
      return "";
    });
    if (bad || leftover.trim() !== "") return null;
  }

  let out = svg.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "").replace(/<style\b[^>]*\/>/gi, "");
  out = out.replace(TAG_RE, (tag: string, name: string, attrs: string | undefined, selfClose: string) => {
    const attrText = attrs ?? "";
    const cm = CLASS_ATTR_RE.exec(attrText);
    const im = ID_ATTR_RE.exec(attrText);
    const classes = (cm?.[1] ?? cm?.[2] ?? "").split(/\s+/).filter(Boolean);
    const localName = name.includes(":") ? name.slice(name.lastIndexOf(":") + 1) : name;

    const decls = rules
      .filter((r) => ruleMatches(r, localName, classes, im?.[1] ?? im?.[2] ?? null))
      .sort((a, b) => a.spec - b.spec || a.order - b.order)
      .map((r) => r.decl)
      .join("");
    if (!cm && !decls) return tag;

    let rest = cm ? attrText.replace(cm[0], () => "") : attrText;
    if (decls) {
      const escaped = decls.replace(/"/g, "&quot;");
      const sm = STYLE_ATTR_RE.exec(rest);
      if (sm) {
        // A style="" written on the element itself beats any stylesheet rule, so it goes last.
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
 * Returns a <g> that draws the logo to fill the given square (cropped to a square like the
 * PNG logo is — "slice"), or null if this logo can't be inlined. No nested <svg>.
 * The caller clips it to the icon's circle / rounded square.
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
    const flat = flattenStyles(svg);
    if (flat === null) return null;
    svg = flat;

    const root = ROOT_RE.exec(svg);
    if (!root || !svg.endsWith("</svg>")) return null;
    const attrs = parseAttrs(root[1]);
    if (!attrs) return null;
    const inner = svg.slice(root[0].length, svg.length - "</svg>".length);

    // The logo's own coordinate box: its viewBox, or 0 0 width height.
    const get = (n: string) => attrs.find((a) => a.name.toLowerCase() === n)?.value;
    let minX = 0;
    let minY = 0;
    let vbW = 0;
    let vbH = 0;
    const vb = /^\s*(-?[\d.]+)[\s,]+(-?[\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*$/.exec(get("viewbox") ?? "");
    if (vb && Number(vb[3]) > 0 && Number(vb[4]) > 0) {
      [minX, minY, vbW, vbH] = [Number(vb[1]), Number(vb[2]), Number(vb[3]), Number(vb[4])];
    } else {
      const w = /^\s*([\d.]+)(?:px)?\s*$/.exec(get("width") ?? "");
      const h = /^\s*([\d.]+)(?:px)?\s*$/.exec(get("height") ?? "");
      if (w && h && Number(w[1]) > 0 && Number(h[1]) > 0) [vbW, vbH] = [Number(w[1]), Number(h[1])];
    }
    if (!(vbW > 0) || !(vbH > 0)) return null; // no usable size: can't be scaled into the circle

    // "slice": scale until the art covers the whole square, centred; the caller's clip trims the overflow.
    const scale = box.size / Math.min(vbW, vbH);
    const tx = box.x + (box.size - vbW * scale) / 2 - minX * scale;
    const ty = box.y + (box.size - vbH * scale) / 2 - minY * scale;

    const kept = attrs
      .filter((a) => !DROPPED_ROOT_ATTRS.has(a.name.toLowerCase()) && !/^on/i.test(a.name))
      .map((a) => ` ${a.name}="${a.value.replace(/"/g, "&quot;")}"`)
      .join("");

    // The art board clip keeps anything drawn outside the logo's own viewBox from showing (a nested
    // <svg> used to do this on its own).
    return (
      `<g transform="translate(${round(tx)} ${round(ty)}) scale(${round(scale)})"${scopeIds(kept)}>` +
      `<defs><clipPath id="qr-logo-artboard"><rect x="${minX}" y="${minY}" width="${vbW}" height="${vbH}" /></clipPath></defs>` +
      `<g clip-path="url(#qr-logo-artboard)">${scopeIds(inner)}</g></g>`
    );
  } catch {
    return null;
  }
}
