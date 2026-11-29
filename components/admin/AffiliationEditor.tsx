"use client";

/**
 * Editor for the card's "More roles & organizations" list.
 *
 * Each entry has a role, the organization it is at and that organization's
 * website. Like the phone / email / social editors it reads and writes one text
 * line per entry ("Role|Organization|Website"), which the API turns into the
 * JSON stored on the card (see lib/affiliations.ts) — so the form value stays a
 * plain string and works with "default template", drafts and validation as is.
 */

import { useEffect, useRef, useState } from "react";
import { Briefcase, Plus, Trash2 } from "lucide-react";
import {
  AFFILIATION_ORG_MAX,
  AFFILIATION_ROLE_MAX,
  MAX_AFFILIATIONS,
  normalizeWebsite,
  parseAffiliationLine,
  serializeAffiliationLine,
  type Affiliation,
} from "@/lib/affiliations";

type Row = Affiliation & { id: number };

let nextId = 1;
const newRow = (partial?: Partial<Affiliation>): Row => ({ id: nextId++, role: "", organization: "", website: "", ...partial });

function rowsFromValue(value: string): Row[] {
  return (value || "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map(parseAffiliationLine)
    .filter((a): a is Affiliation => a !== null)
    .map((a) => newRow(a));
}

/** Rows with neither a role nor an organization say nothing, so they are not sent. */
function serializeRows(rows: Row[]): string {
  return rows
    .filter((r) => r.role.trim() || r.organization.trim())
    .map(serializeAffiliationLine)
    .join("\n");
}

const FIELD =
  "w-full px-3.5 py-2.5 rounded-lg border text-[14px] text-[var(--admin-text-color,#0F172A)] placeholder-[var(--admin-muted-soft,#94A3B8)] bg-white border-[var(--admin-border-color,#E2E8F0)] focus:outline-none focus:ring-2 focus:ring-[var(--admin-primary,#003CBE)]/12 focus:border-[var(--admin-primary,#003CBE)]/40 transition-colors";
const SMALL_LABEL = "block mb-1 text-[12px] font-medium text-[var(--admin-muted-color,#64748B)]";

export function AffiliationEditor({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (next: string) => void;
  error?: string;
}) {
  const [rows, setRows] = useState<Row[]>(() => rowsFromValue(value));
  const lastEmitted = useRef(value || "");

  // The form can change the value from outside (editing another card, reset,
  // "use default template"). Re-read it — but never for our own edits.
  useEffect(() => {
    if ((value || "") !== lastEmitted.current) {
      lastEmitted.current = value || "";
      setRows(rowsFromValue(value || ""));
    }
  }, [value]);

  function commit(next: Row[]) {
    setRows(next);
    const text = serializeRows(next);
    lastEmitted.current = text;
    onChange(text);
  }

  const update = (id: number, patch: Partial<Affiliation>) =>
    commit(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const remove = (id: number) => commit(rows.filter((r) => r.id !== id));

  return (
    <div role="group" aria-label="More roles and organizations" className="space-y-3">
      {rows.map((r, index) => {
        const websiteTyped = r.website.trim() !== "";
        const websiteBad = websiteTyped && normalizeWebsite(r.website) === null;
        const needsName = websiteTyped && !r.role.trim() && !r.organization.trim();
        return (
          <div
            key={r.id}
            className="rounded-xl border border-[var(--admin-border-color,#E2E8F0)] bg-[var(--admin-bg-soft,#F8FAFC)] p-3 sm:p-4"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--admin-text-secondary,#334155)]">
                <Briefcase size={13} /> Role &amp; organization {index + 1}
              </span>
              <button
                type="button"
                onClick={() => remove(r.id)}
                aria-label={`Remove role and organization ${index + 1}`}
                title="Remove"
                className="p-1.5 rounded-lg text-[var(--admin-muted-color,#64748B)] hover:text-[var(--admin-danger,#EF4444)] hover:bg-red-50 transition-colors"
              >
                <Trash2 size={15} />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className={SMALL_LABEL}>Role / job title</label>
                <input
                  type="text"
                  value={r.role}
                  onChange={(e) => update(r.id, { role: e.target.value })}
                  placeholder="e.g. Brand Ambassador"
                  maxLength={AFFILIATION_ROLE_MAX}
                  className={FIELD}
                />
              </div>
              <div>
                <label className={SMALL_LABEL}>Organization</label>
                <input
                  type="text"
                  value={r.organization}
                  onChange={(e) => update(r.id, { organization: e.target.value })}
                  placeholder="e.g. Pashupati Paints"
                  maxLength={AFFILIATION_ORG_MAX}
                  className={FIELD}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={SMALL_LABEL}>Website (optional)</label>
                <input
                  type="url"
                  inputMode="url"
                  value={r.website}
                  onChange={(e) => update(r.id, { website: e.target.value })}
                  placeholder="https://pashupatipaints.com"
                  aria-invalid={websiteBad || undefined}
                  className={`${FIELD} ${websiteBad ? "!border-[var(--admin-danger,#EF4444)]" : ""}`}
                />
                {websiteBad && (
                  <p role="alert" className="mt-1.5 text-[12px] font-medium text-[var(--admin-danger,#EF4444)]">
                    This is not a valid website link, so it will not be saved. Example: https://example.com
                  </p>
                )}
                {needsName && !websiteBad && (
                  <p className="mt-1.5 text-[12px] font-medium text-amber-600">
                    Add a role or an organization name — a website on its own is not saved.
                  </p>
                )}
              </div>
            </div>
          </div>
        );
      })}

      {rows.length < MAX_AFFILIATIONS ? (
        <button
          type="button"
          onClick={() => commit([...rows, newRow()])}
          className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-[var(--admin-border-color,#CBD5E1)] px-3.5 py-2.5 text-[13px] font-medium text-[var(--admin-primary,#003CBE)] hover:bg-[var(--admin-primary-light,#003CBE12)] transition-colors"
        >
          <Plus size={14} /> {rows.length === 0 ? "Add a role & organization" : "Add another role & organization"}
        </button>
      ) : (
        <p className="text-[12px] text-[var(--admin-muted-color,#64748B)]">You can add up to {MAX_AFFILIATIONS} entries.</p>
      )}
      <p className="text-[12px] text-[var(--admin-muted-color,#64748B)]">
        Shown on the card under &quot;More roles &amp; organizations&quot;, and tapping an entry opens its website. The main role and
        organization above stay as they are. Entries left empty are ignored.
      </p>
      {error && (
        <p role="alert" className="text-[12px] font-medium text-[var(--admin-danger,#EF4444)]">
          {error}
        </p>
      )}
    </div>
  );
}
