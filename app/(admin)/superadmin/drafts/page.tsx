"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { FolderOpen, Globe, Pencil, Trash2, UserRound, Clock } from "lucide-react";
import {
  AdminPageHeader,
  AdminButton,
  AdminLoading,
  AdminEmptyState,
  AdminToast,
} from "@/components/admin/ui";
import { useConfirm } from "@/components/admin/ConfirmDialog";

/**
 * Drafts — the folder where every "Save draft" lands.
 *
 * A draft is a work-in-progress contact card: visitors can't see it and its
 * QR code does not work until it is published. Drafts are shown in grey on
 * purpose so they are never mistaken for live cards. From here the admin can
 * continue editing (opens the normal editor), publish, or delete a draft.
 */

type DraftCard = {
  id: string;
  name: string;
  role: string;
  avatar: string | null;
  phones: string;
  emails: string;
  isDraft: boolean;
  updatedAt: string;
};

function countJsonList(raw: string): number {
  try {
    const v = JSON.parse(raw || "[]");
    return Array.isArray(v) ? v.length : 0;
  } catch {
    return 0;
  }
}

/** How complete a draft is: name, role, photo, a phone and an email. */
function completeness(card: DraftCard) {
  const checks = [
    { label: "Name", done: !!card.name.trim() },
    { label: "Role", done: !!card.role.trim() },
    { label: "Photo", done: !!card.avatar },
    { label: "Phone", done: countJsonList(card.phones) > 0 },
    { label: "Email", done: countJsonList(card.emails) > 0 },
  ];
  return { checks, done: checks.filter((c) => c.done).length, total: checks.length };
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr} hour${hr === 1 ? "" : "s"} ago`;
  const day = Math.round(hr / 24);
  if (day < 30) return `${day} day${day === 1 ? "" : "s"} ago`;
  return new Date(iso).toLocaleDateString();
}

function announceChange() {
  window.dispatchEvent(new Event("cc:cards-changed"));
}

export default function DraftsPage() {
  const [drafts, setDrafts] = useState<DraftCard[] | null>(null); // null = loading
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);
  const { confirm, ConfirmDialog } = useConfirm();

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/contact-cards");
      const d = await r.json();
      if (d.ok && Array.isArray(d.cards)) {
        setDrafts((d.cards as DraftCard[]).filter((c) => c.isDraft));
      } else {
        setDrafts([]);
        setToast({ msg: d.error || "Could not load drafts", type: "error" });
      }
    } catch {
      setDrafts([]);
      setToast({ msg: "Network error", type: "error" });
    }
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(id);
  }, [load]);

  const publish = async (card: DraftCard) => {
    if (!card.name.trim()) {
      setToast({ msg: "Add the team member name first — open the draft and fill it in", type: "error" });
      return;
    }
    setBusyId(card.id);
    try {
      const r = await fetch(`/api/admin/contact-cards/${card.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isDraft: false }),
      });
      const d = await r.json();
      if (d.ok) {
        setToast({ msg: "Published — the card and its QR code are now live", type: "success" });
        await load();
        announceChange();
      } else {
        setToast({ msg: d.error || "Failed to publish", type: "error" });
      }
    } catch {
      setToast({ msg: "Network error", type: "error" });
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (card: DraftCard) => {
    const label = card.name.trim() || "this untitled draft";
    const ok = await confirm({
      title: "Delete draft",
      message: `Delete ${label}? This cannot be undone.`,
      confirmText: "Delete",
      variant: "danger",
    });
    if (!ok) return;
    setBusyId(card.id);
    try {
      const r = await fetch(`/api/admin/contact-cards/${card.id}`, { method: "DELETE" });
      const d = await r.json();
      if (d.ok) {
        setToast({ msg: "Draft deleted", type: "success" });
        await load();
        announceChange();
      } else {
        setToast({ msg: d.error || "Failed to delete", type: "error" });
      }
    } catch {
      setToast({ msg: "Network error", type: "error" });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <AdminPageHeader
        title="Drafts"
        description="Cards you started but haven't published. Visitors can't see them and their QR codes don't work until you publish."
        action={
          <Link
            href="/superadmin/contact-cards"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[var(--admin-border-color,#E2E8F0)] bg-white text-[14px] font-medium text-[var(--admin-text-color,#0F172A)] hover:bg-[var(--admin-border-soft,#F1F5F9)] transition-colors"
          >
            Back to Contact Cards
          </Link>
        }
      />

      {drafts === null ? (
        <AdminLoading variant="cards" />
      ) : drafts.length === 0 ? (
        <AdminEmptyState
          icon={FolderOpen}
          message="No drafts yet"
          subtext='When you click "Save draft" while creating a card, it is kept here until you publish it.'
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {drafts.map((card) => {
            const { checks, done, total } = completeness(card);
            const busy = busyId === card.id;
            return (
              <div
                key={card.id}
                className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 flex flex-col gap-4"
              >
                <div className="flex items-start gap-3">
                  <div className="w-14 h-14 rounded-xl overflow-hidden bg-slate-200 flex items-center justify-center flex-shrink-0">
                    {card.avatar ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={card.avatar} alt="" className="w-full h-full object-cover grayscale opacity-80" />
                    ) : (
                      <UserRound size={22} className="text-slate-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <span className="inline-flex items-center rounded-full bg-slate-200 text-slate-600 text-[11px] font-semibold px-2 py-0.5 mb-1">
                      DRAFT
                    </span>
                    <p className="text-[16px] font-semibold text-slate-600 truncate">
                      {card.name.trim() || "Untitled draft"}
                    </p>
                    <p className="text-[13px] text-slate-400 truncate">{card.role.trim() || "No role yet"}</p>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[12px] text-slate-500 mb-1.5">
                    <span>
                      {done} of {total} details filled
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} /> {timeAgo(card.updatedAt)}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                    <div className="h-full rounded-full bg-slate-400" style={{ width: `${(done / total) * 100}%` }} />
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2.5">
                    {checks.map((c) => (
                      <span
                        key={c.label}
                        className={`text-[11px] px-2 py-0.5 rounded-full border ${
                          c.done
                            ? "bg-white border-slate-300 text-slate-600"
                            : "bg-transparent border-slate-200 text-slate-400 line-through decoration-slate-300"
                        }`}
                      >
                        {c.label}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2 mt-auto pt-1">
                  <Link
                    href={`/superadmin/contact-cards?edit=${card.id}`}
                    style={{ color: "#fff" }}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg bg-[var(--admin-primary,#003CBE)] text-[14px] font-semibold hover:opacity-90 transition-opacity"
                  >
                    <Pencil size={14} /> Continue editing
                  </Link>
                  <AdminButton
                    variant="outline"
                    disabled={busy || !card.name.trim()}
                    onClick={() => void publish(card)}
                    title={card.name.trim() ? "Publish — its URL and QR go live" : "Add the name first"}
                  >
                    <Globe size={14} /> Publish
                  </AdminButton>
                  <button
                    type="button"
                    onClick={() => void remove(card)}
                    disabled={busy}
                    aria-label="Delete draft"
                    title="Delete draft"
                    className="p-2.5 rounded-lg text-slate-400 hover:text-[var(--admin-danger,#EF4444)] hover:bg-red-50 transition-colors disabled:opacity-50"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {ConfirmDialog}
      {toast && <AdminToast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
    </>
  );
}
