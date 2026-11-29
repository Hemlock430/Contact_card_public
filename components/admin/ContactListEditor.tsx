"use client";

/**
 * Easy editors for the contact-card phone / email / social-link lists.
 *
 * Instead of typing "Label|Number|Type" by hand, the admin picks a type from
 * a dropdown and fills in one box. Each editor still reads and writes the
 * exact same one-line-per-entry text the API already understands
 * (phonesRaw / emailsRaw / socialLinksRaw), so the server, the saved data,
 * the card page and the vCard export are unchanged.
 */

import { useEffect, useRef, useState } from "react";
import { Plus, Trash2 } from "lucide-react";

type Option = { value: string; label: string };
type Row = { id: number; kind: string; label: string; value: string };

type Config = {
  kinds: Option[];
  defaultKind: string;
  /** Name shown for a row when the label box is left empty. */
  defaultLabel: (kind: string) => string;
  valuePlaceholder: (kind: string) => string;
  valueInputType: "tel" | "email" | "url";
  /** Show the optional free-text label box next to the dropdown. */
  showLabel: (kind: string) => boolean;
  labelPlaceholder: (kind: string) => string;
  serialize: (row: Row) => string | null;
  parse: (line: string) => Omit<Row, "id"> | null;
  addText: string;
  emptyHint: string;
};

let nextId = 1;
const newRow = (cfg: Config, partial?: Partial<Omit<Row, "id">>): Row => ({
  id: nextId++,
  kind: cfg.defaultKind,
  label: "",
  value: "",
  ...partial,
});

function rowsFromValue(cfg: Config, value: string): Row[] {
  const rows = (value || "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => cfg.parse(l))
    .filter((r): r is Omit<Row, "id"> => r !== null)
    .map((r) => newRow(cfg, r));
  return rows.length ? rows : [newRow(cfg)];
}

function serializeRows(cfg: Config, rows: Row[]): string {
  return rows
    .map((r) => cfg.serialize(r))
    .filter((l): l is string => !!l)
    .join("\n");
}

const FIELD =
  "px-3.5 py-2.5 rounded-lg border text-[14px] text-[var(--admin-text-color,#0F172A)] placeholder-[var(--admin-muted-soft,#94A3B8)] bg-white border-[var(--admin-border-color,#E2E8F0)] focus:outline-none focus:ring-2 focus:ring-[var(--admin-primary,#003CBE)]/12 focus:border-[var(--admin-primary,#003CBE)]/40 transition-colors";

function ListEditor({
  cfg,
  value,
  onChange,
  error,
  ariaLabel,
}: {
  cfg: Config;
  value: string;
  onChange: (next: string) => void;
  error?: string;
  ariaLabel: string;
}) {
  const [rows, setRows] = useState<Row[]>(() => rowsFromValue(cfg, value));
  const lastEmitted = useRef(value || "");

  // The form can change the value from outside (editing another card, reset,
  // "use default template"). Re-read it — but never for our own edits.
  useEffect(() => {
    if ((value || "") !== lastEmitted.current) {
      lastEmitted.current = value || "";
      setRows(rowsFromValue(cfg, value || ""));
    }
  }, [value, cfg]);

  function commit(next: Row[]) {
    setRows(next);
    const text = serializeRows(cfg, next);
    lastEmitted.current = text;
    onChange(text);
  }

  const update = (id: number, patch: Partial<Row>) =>
    commit(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const remove = (id: number) => {
    const next = rows.filter((r) => r.id !== id);
    commit(next.length ? next : [newRow(cfg)]);
  };

  return (
    <div role="group" aria-label={ariaLabel} className="space-y-2.5">
      {rows.map((r) => (
        // Phone: type + label side by side, then the number with its remove button (two short lines
        // instead of four stacked boxes); one single row from the "sm" width up.
        <div key={r.id} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          <select
            aria-label={`${ariaLabel} type`}
            value={r.kind}
            onChange={(e) => update(r.id, { kind: e.target.value })}
            className={`${FIELD} min-w-0 grow basis-[calc(50%-0.25rem)] sm:w-[170px] sm:grow-0 sm:basis-auto sm:shrink-0`}
          >
            {cfg.kinds.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
          {cfg.showLabel(r.kind) && (
            <input
              type="text"
              aria-label={`${ariaLabel} label`}
              value={r.label}
              onChange={(e) => update(r.id, { label: e.target.value })}
              placeholder={cfg.labelPlaceholder(r.kind)}
              maxLength={60}
              className={`${FIELD} min-w-0 grow basis-[calc(50%-0.25rem)] sm:w-[150px] sm:grow-0 sm:basis-auto sm:shrink-0`}
            />
          )}
          <input
            type={cfg.valueInputType}
            aria-label={`${ariaLabel} value`}
            value={r.value}
            onChange={(e) => update(r.id, { value: e.target.value })}
            placeholder={cfg.valuePlaceholder(r.kind)}
            className={`${FIELD} min-w-0 grow basis-[calc(100%-3.25rem)] sm:basis-auto sm:flex-1`}
          />
          <button
            type="button"
            onClick={() => remove(r.id)}
            aria-label="Remove this entry"
            title="Remove"
            className="shrink-0 p-2.5 rounded-lg text-[var(--admin-muted-color,#64748B)] hover:text-[var(--admin-danger,#EF4444)] hover:bg-red-50 transition-colors"
          >
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => commit([...rows, newRow(cfg)])}
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--admin-primary,#003CBE)] hover:underline"
      >
        <Plus size={14} /> {cfg.addText}
      </button>
      {cfg.emptyHint && <p className="text-[12px] text-[var(--admin-muted-color,#64748B)]">{cfg.emptyHint}</p>}
      {error && (
        <p role="alert" className="text-[12px] font-medium text-[var(--admin-danger,#EF4444)]">
          {error}
        </p>
      )}
    </div>
  );
}

// ── Phones ──────────────────────────────────────────────────────────────────

const PHONE_KINDS: Option[] = [
  { value: "mobile", label: "Phone / Mobile" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "office", label: "Office" },
  { value: "home", label: "Home" },
];
const PHONE_NAMES: Record<string, string> = {
  mobile: "Mobile",
  whatsapp: "WhatsApp",
  office: "Office",
  home: "Home",
};

const PHONE_CFG: Config = {
  kinds: PHONE_KINDS,
  defaultKind: "mobile",
  defaultLabel: (k) => PHONE_NAMES[k] ?? "Phone",
  valuePlaceholder: () => "+977 98-0000 0000",
  valueInputType: "tel",
  showLabel: () => true,
  labelPlaceholder: () => "Label (optional)",
  serialize: (r) => {
    const number = r.value.trim();
    if (!number) return null;
    const label = (r.label.trim() || PHONE_NAMES[r.kind] || "Phone").replace(/\|/g, " ");
    return `${label}|${number.replace(/\|/g, " ")}|${r.kind}`;
  },
  parse: (line) => {
    const [label = "", number = "", type = ""] = line.split("|").map((s) => s.trim());
    const kind = PHONE_KINDS.some((k) => k.value === type.toLowerCase()) ? type.toLowerCase() : "mobile";
    // A label equal to the default is shown as an empty (placeholder) box.
    const shown = label === PHONE_NAMES[kind] ? "" : label;
    return { kind, label: shown, value: number };
  },
  addText: "Add another phone number",
  emptyHint: "",
};

// ── Emails ──────────────────────────────────────────────────────────────────

const EMAIL_KINDS: Option[] = [
  { value: "work", label: "Work" },
  { value: "personal", label: "Personal" },
  { value: "home", label: "Home" },
];
const EMAIL_NAMES: Record<string, string> = { work: "Work", personal: "Personal", home: "Home" };

const EMAIL_CFG: Config = {
  kinds: EMAIL_KINDS,
  defaultKind: "work",
  defaultLabel: (k) => EMAIL_NAMES[k] ?? "Email",
  valuePlaceholder: () => "name@example.com",
  valueInputType: "email",
  showLabel: () => true,
  labelPlaceholder: () => "Label (optional)",
  serialize: (r) => {
    const address = r.value.trim();
    if (!address) return null;
    const label = (r.label.trim() || EMAIL_NAMES[r.kind] || "Email").replace(/\|/g, " ");
    return `${label}|${address.replace(/\|/g, " ")}|${r.kind}`;
  },
  parse: (line) => {
    const [label = "", address = "", type = ""] = line.split("|").map((s) => s.trim());
    const kind = EMAIL_KINDS.some((k) => k.value === type.toLowerCase()) ? type.toLowerCase() : "work";
    const shown = label === EMAIL_NAMES[kind] ? "" : label;
    return { kind, label: shown, value: address };
  },
  addText: "Add another email",
  emptyHint: "",
};

// ── Social links ────────────────────────────────────────────────────────────

const SOCIAL_KINDS: Option[] = [
  { value: "Facebook", label: "Facebook" },
  { value: "Instagram", label: "Instagram" },
  { value: "YouTube", label: "YouTube" },
  { value: "LinkedIn", label: "LinkedIn" },
  { value: "X (Twitter)", label: "X (Twitter)" },
  { value: "TikTok", label: "TikTok" },
  { value: "WhatsApp", label: "WhatsApp" },
  { value: "Telegram", label: "Telegram" },
  { value: "GitHub", label: "GitHub" },
  { value: "Behance", label: "Behance" },
  { value: "Dribbble", label: "Dribbble" },
  { value: "Website", label: "Website" },
  { value: "__other", label: "Other…" },
];

const SOCIAL_PLACEHOLDERS: Record<string, string> = {
  Facebook: "https://www.facebook.com/yourname",
  Instagram: "https://www.instagram.com/yourname",
  YouTube: "https://www.youtube.com/@yourchannel",
  LinkedIn: "https://www.linkedin.com/in/yourname",
  "X (Twitter)": "https://x.com/yourname",
  TikTok: "https://www.tiktok.com/@yourname",
  WhatsApp: "https://wa.me/97798XXXXXXXX",
  Telegram: "https://t.me/yourname",
  GitHub: "https://github.com/yourname",
  Behance: "https://www.behance.net/yourname",
  Dribbble: "https://dribbble.com/yourname",
  Website: "https://yourwebsite.com",
};

const SOCIAL_CFG: Config = {
  kinds: SOCIAL_KINDS,
  defaultKind: "Facebook",
  defaultLabel: (k) => (k === "__other" ? "Link" : k),
  valuePlaceholder: (k) => SOCIAL_PLACEHOLDERS[k] ?? "https://…",
  valueInputType: "url",
  showLabel: (k) => k === "__other",
  labelPlaceholder: () => "Name (e.g. Behance)",
  serialize: (r) => {
    const url = r.value.trim();
    if (!url) return null;
    const label = (r.kind === "__other" ? r.label.trim() || "Link" : r.kind).replace(/[:\n]/g, " ");
    return `${label}: ${url}`;
  },
  parse: (line) => {
    // "Label: https://…" — or just a URL.
    const m = line.match(/^(.{1,60}?)\s*:\s*((?:https?:\/\/|mailto:|tel:|\/\/|[^\s/:]+\.[a-z]{2,}).*)$/i);
    const label = m ? m[1].trim() : "";
    const url = m ? m[2].trim() : line;
    const known = SOCIAL_KINDS.find(
      (k) => k.value !== "__other" && k.value.toLowerCase() === label.toLowerCase()
    );
    if (known) return { kind: known.value, label: "", value: url };
    // A legacy "twitter" label still maps onto the X (Twitter) option.
    if (/^(twitter|x)$/i.test(label)) return { kind: "X (Twitter)", label: "", value: url };
    return { kind: "__other", label: /^https?$/i.test(label) ? "" : label, value: url };
  },
  addText: "Add another social link",
  emptyHint: "Paste the full link, starting with https://",
};

// ── Public components ───────────────────────────────────────────────────────

type EditorProps = { value: string; onChange: (next: string) => void; error?: string };

export function PhoneListEditor(props: EditorProps) {
  return <ListEditor cfg={PHONE_CFG} ariaLabel="Phone" {...props} />;
}
export function EmailListEditor(props: EditorProps) {
  return <ListEditor cfg={EMAIL_CFG} ariaLabel="Email" {...props} />;
}
export function SocialListEditor(props: EditorProps) {
  return <ListEditor cfg={SOCIAL_CFG} ariaLabel="Social link" {...props} />;
}
