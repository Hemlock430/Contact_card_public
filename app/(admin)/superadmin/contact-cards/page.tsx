"use client";

import { useCallback, useEffect, useState } from "react";
import { Controller } from "react-hook-form";
import { Plus, Trash2, Download, QrCode, Link as LinkIcon, UserRound, Copy, Check, Pencil, Save, BookmarkPlus, X } from "lucide-react";
import {
  AdminPageHeader, AdminButton, AdminLoading, AdminEmptyState, AdminToast, AdminModal, AdminInput, AdminTextarea, AdminLabel,
  AdminTable, AdminActionGroup, AdminIconAction, AdminIconLink, AdminTooltip, AdminViewModeToggle, useAdminViewMode,
  ADMIN_CARD_ITEM_CLASS, type AdminTableColumn,
} from "@/components/admin/ui";
import { UploadField } from "@/components/admin/UploadField";
import { useConfirm } from "@/components/admin/ConfirmDialog";
import { useResettableForm } from "@/lib/hooks/use-resettable-form";
import { confirmDiscardIfDirty } from "@/lib/hooks/use-unsaved-changes";
import { applyServerErrors } from "@/lib/form-helpers";
import { contactCardSchema, type ContactCardFormValues } from "@/lib/schemas/admin-crud";

type ContactCard = {
  id: string;
  name: string;
  role: string;
  code: string;
  sharerId: string;
  avatar: string | null;
  bio: string;
  phones: string;
  emails: string;
  officeAddress: string | null;
  websiteUrl: string | null;
  socialLinks: string;
  organization: string | null;
  cardLogoUrl: string | null;
  qrCenterIconUrl: string | null;
  cardBrandColor: string | null;
  footerTextLine1: string | null;
  footerTextLine2: string | null;
  createdAt: string;
};

const EMPTY_CARD_FORM: ContactCardFormValues = {
  name: "",
  role: "",
  organization: "",
  bio: "",
  avatar: "",
  phonesRaw: "",
  emailsRaw: "",
  officeAddress: "",
  websiteUrl: "",
  socialLinksRaw: "",
  cardLogoUrl: "",
  qrCenterIconUrl: "",
  cardBrandColor: "",
  footerTextLine1: "",
  footerTextLine2: "",
};

const CARD_FIELDS = [
  "name", "role", "organization", "bio", "avatar", "phonesRaw", "emailsRaw",
  "officeAddress", "websiteUrl", "socialLinksRaw", "cardLogoUrl",
  "qrCenterIconUrl", "cardBrandColor", "footerTextLine1", "footerTextLine2",
] as const;

function buildContactCardPayload(values: ContactCardFormValues) {
  // phones/emails/socials are sent as the raw textarea strings — the API
  // normalizes them into the JSON arrays stored on the card.
  return {
    name: values.name,
    role: values.role,
    organization: values.organization,
    bio: values.bio,
    avatar: values.avatar,
    phonesRaw: values.phonesRaw,
    emailsRaw: values.emailsRaw,
    officeAddress: values.officeAddress,
    websiteUrl: values.websiteUrl,
    socialLinksRaw: values.socialLinksRaw,
    cardLogoUrl: values.cardLogoUrl,
    qrCenterIconUrl: values.qrCenterIconUrl,
    cardBrandColor: values.cardBrandColor,
    footerTextLine1: values.footerTextLine1,
    footerTextLine2: values.footerTextLine2,
  };
}

function ContactCardFormModal({
  open,
  mode,
  editingCardId,
  initialValues,
  dataVersion,
  prefilledFromDefault,
  onSaveAsDefault,
  onRemoveDefault,
  onClose,
  onSaved,
  onError,
}: {
  open: boolean;
  mode: "create" | "edit";
  editingCardId: string | null;
  initialValues: ContactCardFormValues;
  dataVersion: number;
  prefilledFromDefault: boolean;
  onSaveAsDefault: (values: ContactCardFormValues) => Promise<boolean>;
  onRemoveDefault: () => void;
  onClose: () => void;
  onSaved: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  if (!open) return null;
  return (
    <ContactCardFormModalInner
      key={mode === "edit" ? `edit:${editingCardId}:${dataVersion}` : "create"}
      mode={mode}
      editingCardId={editingCardId}
      initialValues={initialValues}
      dataVersion={dataVersion}
      prefilledFromDefault={prefilledFromDefault}
      onSaveAsDefault={onSaveAsDefault}
      onRemoveDefault={onRemoveDefault}
      onClose={onClose}
      onSaved={onSaved}
      onError={onError}
    />
  );
}

function ContactCardFormModalInner({
  mode,
  editingCardId,
  initialValues,
  dataVersion,
  prefilledFromDefault,
  onSaveAsDefault,
  onRemoveDefault,
  onClose,
  onSaved,
  onError,
}: {
  mode: "create" | "edit";
  editingCardId: string | null;
  initialValues: ContactCardFormValues;
  dataVersion: number;
  prefilledFromDefault: boolean;
  onSaveAsDefault: (values: ContactCardFormValues) => Promise<boolean>;
  onRemoveDefault: () => void;
  onClose: () => void;
  onSaved: (msg: string) => void;
  onError: (msg: string) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [savingDefault, setSavingDefault] = useState(false);
  const { confirm, ConfirmDialog } = useConfirm();

  const {
    register,
    control,
    handleSubmit,
    setError,
    getValues,
    formState: { errors, isDirty },
  } = useResettableForm<ContactCardFormValues>({
    schema: contactCardSchema,
    defaultValues: initialValues,
    resetKey: `${mode}:${editingCardId ?? "new"}:${dataVersion}`,
  });

  const handleBeforeClose = () => (saving ? false : confirmDiscardIfDirty(isDirty, confirm, "contact card"));
  const requestClose = async () => {
    if (saving) return;
    if (await handleBeforeClose()) onClose();
  };

  const onValid = async (values: ContactCardFormValues) => {
    setSaving(true);
    try {
      const payload = buildContactCardPayload(values);
      const res = await fetch(
        mode === "create" ? "/api/admin/contact-cards" : `/api/admin/contact-cards/${editingCardId}`,
        {
          method: mode === "create" ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        const { summary } = applyServerErrors(data, setError, CARD_FIELDS, "Failed to save the contact card.");
        onError(summary);
        setSaving(false);
        return;
      }
      onSaved(mode === "create" ? "Contact card created" : "Contact card saved");
    } catch {
      onError("Network error");
      setSaving(false);
    }
  };

  // "Save as default" stores the current form content (WITHOUT the name —
  // every card is a different person) as the template that prefills the
  // "New Contact Card" editor. No schema validation needed: everything is
  // optional, and the API whitelist-clamps each field.
  const handleSaveAsDefaultHere = async () => {
    if (savingDefault) return;
    setSavingDefault(true);
    try {
      await onSaveAsDefault(getValues());
    } finally {
      setSavingDefault(false);
    }
  };

  return (
    <>
    <AdminModal
      open
      onClose={saving ? () => {} : onClose}
      onBeforeClose={handleBeforeClose}
      isDirty={isDirty}
      title={mode === "create" ? "New Contact Card" : "Edit Contact Card"}
      size="xl"
      footer={
        <>
          <AdminButton variant="secondary" onClick={() => void requestClose()} disabled={saving}>Cancel</AdminButton>
          <AdminButton
            variant="outline"
            onClick={() => void handleSaveAsDefaultHere()}
            disabled={saving}
            loading={savingDefault}
            title="Save this content as the template for new cards (the name is not saved)"
          >
            <BookmarkPlus size={14} /> Save as default
          </AdminButton>
          <AdminButton type="submit" form="contact-card-modal-form" loading={saving}>
            <Save size={14} /> {mode === "create" ? "Create Card" : "Save Changes"}
          </AdminButton>
        </>
      }
    >
      <form id="contact-card-modal-form" noValidate onSubmit={handleSubmit(onValid)} className="space-y-6">
        {mode === "create" && prefilledFromDefault && (
          <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[var(--admin-primary-light,#003CBE12)] border border-[var(--admin-border-color,#E2E8F0)]">
            <p className="text-[13px] text-[var(--admin-text-secondary,#334155)] m-0">
              Prefilled from your saved default — just type the team member&apos;s name and adjust anything else.
            </p>
            <AdminButton variant="ghost" onClick={onRemoveDefault} className="flex-shrink-0 !px-2.5 !py-1.5 text-[12px]">
              <X size={13} /> Remove default
            </AdminButton>
          </div>
        )}
        <section>
          <h3 className="text-[15px] font-semibold text-[var(--admin-text-color,#0F172A)] mb-3 pb-2 border-b border-[var(--admin-border-color,#E2E8F0)]">Team Member</h3>
          <div className="space-y-4">
            <AdminInput
              label="Team member name *"
              error={errors.name?.message}
              placeholder="e.g. Brijesh Menon"
              autoFocus
              {...register("name")}
            />
            <p className="text-[13px] text-[var(--admin-muted-color,#64748B)] -mt-2">Free text — type any name. It becomes the card headline, the short URL slug and the vCard file name.</p>
            <AdminInput label="Role / job title" error={errors.role?.message} placeholder="e.g. Creative Director" {...register("role")} />
            <Controller
              name="avatar"
              control={control}
              render={({ field }) => (
                <UploadField label="Team photo (avatar)" value={field.value} onChange={field.onChange} error={errors.avatar?.message} />
              )}
 />
            <p className="text-[13px] text-[var(--admin-muted-color,#64748B)] -mt-2">Shown as the round photo on the public card and embedded in the saved contact (.vcf).</p>
          </div>
        </section>

        <section>
          <h3 className="text-[15px] font-semibold text-[var(--admin-text-color,#0F172A)] mb-3 pb-2 border-b border-[var(--admin-border-color,#E2E8F0)]">Organization &amp; Bio</h3>
          <div className="space-y-4">
            <AdminInput label="Organization (shown under role on the card)" error={errors.organization?.message} placeholder="V-Chitra Pvt. Ltd." {...register("organization")} />
            <AdminTextarea label="Bio (full description)" error={errors.bio?.message} placeholder="Short bio paragraph shown on the contact card..." rows={4} {...register("bio")} />
          </div>
        </section>

        <section>
          <h3 className="text-[15px] font-semibold text-[var(--admin-text-color,#0F172A)] mb-3 pb-2 border-b border-[var(--admin-border-color,#E2E8F0)]">Phone Numbers</h3>
          <AdminTextarea label="Phones (one per line: Label|Number|Type)" error={errors.phonesRaw?.message} placeholder={"Mobile|+977 98-0000 0000|mobile\nWhatsApp|+977 98-0000 0000|whatsapp\nOffice|+977 1-5000 000|office"} rows={3} {...register("phonesRaw")} />
          <p className="text-[13px] text-[var(--admin-muted-color,#64748B)] -mt-2">Type options: <code>mobile</code> | <code>whatsapp</code> | <code>office</code></p>
        </section>

        <section>
          <h3 className="text-[15px] font-semibold text-[var(--admin-text-color,#0F172A)] mb-3 pb-2 border-b border-[var(--admin-border-color,#E2E8F0)]">Email Addresses</h3>
          <AdminTextarea label="Emails (one per line: Label|Address|Type)" error={errors.emailsRaw?.message} placeholder={"Work|hem@v-chitra.com|work\nPersonal|hello@v-chitra.com|personal"} rows={3} {...register("emailsRaw")} />
          <p className="text-[13px] text-[var(--admin-muted-color,#64748B)] -mt-2">Type options: <code>work</code> | <code>personal</code></p>
        </section>

        <section>
          <h3 className="text-[15px] font-semibold text-[var(--admin-text-color,#0F172A)] mb-3 pb-2 border-b border-[var(--admin-border-color,#E2E8F0)]">Office &amp; Web</h3>
          <div className="space-y-4">
            <AdminTextarea label="Office Address (multi-line)" error={errors.officeAddress?.message} placeholder={"Jhamsikhel, Lalitpur\nKathmandu, Nepal"} rows={2} {...register("officeAddress")} />
            <AdminInput label="Personal Website URL" error={errors.websiteUrl?.message} placeholder="https://v-chitra.com" {...register("websiteUrl")} />
            <AdminTextarea label="Social Links (one per line: Label: URL)" error={errors.socialLinksRaw?.message} placeholder={"Linkedin: https://www.linkedin.com/in/name\nTwitter: https://twitter.com/name"} rows={3} {...register("socialLinksRaw")} />
          </div>
        </section>

        <section>
          <h3 className="text-[15px] font-semibold text-[var(--admin-text-color,#0F172A)] mb-3 pb-2 border-b border-[var(--admin-border-color,#E2E8F0)]">Branding &amp; Card Customization</h3>
          <div className="space-y-4">
            <Controller
              name="cardLogoUrl"
              control={control}
              render={({ field }) => (
                <UploadField label="Card Top-Left Logo" value={field.value} onChange={field.onChange} error={errors.cardLogoUrl?.message} />
              )}
            />
            <p className="text-[13px] text-[var(--admin-muted-color,#64748B)] -mt-2">Shown in the top-left of the contact card. Leave empty to use the global agency logo.</p>
            <Controller
              name="qrCenterIconUrl"
              control={control}
              render={({ field }) => (
                <UploadField label="QR Center Icon (PNG)" value={field.value} onChange={field.onChange} error={errors.qrCenterIconUrl?.message} />
              )}
            />
            <p className="text-[13px] text-[var(--admin-muted-color,#64748B)] -mt-2">Embedded in the center of the QR code SVG. Leave empty to use the global agency logo.</p>
            <div>
              <Controller
                name="cardBrandColor"
                control={control}
                render={({ field }) => (
                  <div className="flex items-center gap-3">
                    <input type="color" value={field.value || "#c08ab4"} onChange={(e) => field.onChange(e.target.value)} className="w-12 h-12 rounded-lg border border-[var(--admin-border-color,#E2E8F0)] cursor-pointer flex-shrink-0" />
                    <div className="flex-1">
                      <AdminLabel>Brand Color</AdminLabel>
                      <input
                        type="text"
                        value={field.value}
                        onChange={(e) => field.onChange(e.target.value)}
                        onBlur={field.onBlur}
                        aria-invalid={errors.cardBrandColor ? true : undefined}
                        placeholder="#c08ab4 (default)"
                        className={`w-full px-3 py-2 text-[15px] rounded-lg border bg-white font-mono ${
                          errors.cardBrandColor ? "border-[var(--admin-danger,#EF4444)]" : "border-[var(--admin-border-color,#E2E8F0)]"
                        }`}
                      />
                    </div>
                  </div>
                )}
              />
              {errors.cardBrandColor && (
                <p role="alert" className="mt-1.5 text-[12px] font-medium text-[var(--admin-danger,#EF4444)]">
                  {errors.cardBrandColor.message}
                </p>
              )}
            </div>
            <p className="text-[13px] text-[var(--admin-muted-color,#64748B)] -mt-2">Used for buttons, icons, role text, and section labels on the card. Default is #c08ab4.</p>
            <div className="grid md:grid-cols-2 gap-4">
              <AdminInput label="Footer Text Line 1" error={errors.footerTextLine1?.message} placeholder="V-Chitra (defaults to site name)" {...register("footerTextLine1")} />
              <AdminInput label="Footer Text Line 2" error={errors.footerTextLine2?.message} placeholder="Powered by V-Chitra" {...register("footerTextLine2")} />
            </div>
          </div>
        </section>
      </form>
    </AdminModal>
    {ConfirmDialog}
    </>
  );
}

export default function ContactCardsPage() {
  const [cards, setCards] = useState<ContactCard[]>([]);
  const [loading, setLoading] = useState(true);

  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState<"create" | "edit">("create");
  const [cardForm, setCardForm] = useState<ContactCardFormValues>(EMPTY_CARD_FORM);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [dataVersion, setDataVersion] = useState(0);

  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useAdminViewMode("contact-cards", "grid");
  const { confirm, ConfirmDialog } = useConfirm();

  const [qrThumbs, setQrThumbs] = useState<Record<string, string>>({});

  // The saved "default card template" (loaded once) — prefills the
  // "New Contact Card" editor so repeated cards start from the studio's
  // standard content instead of a blank form.
  const [savedDefault, setSavedDefault] = useState<ContactCardFormValues | null>(null);
  const [prefilledFromDefault, setPrefilledFromDefault] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setQrThumbs({});
    fetch("/api/admin/contact-cards")
      .then(async (r) => { const t = await r.text(); return t && t.trim() ? JSON.parse(t) : { ok: false }; })
      .then((c) => {
        if (c.ok) setCards(c.cards || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    const id = window.setTimeout(() => { load(); }, 0);
    return () => window.clearTimeout(id);
  }, [load]);

  // Load the saved default template once (best-effort — if the request
  // fails the editor simply starts empty).
  useEffect(() => {
    const id = window.setTimeout(() => {
      fetch("/api/admin/contact-cards/default")
        .then(async (r) => { const t = await r.text(); return t && t.trim() ? JSON.parse(t) : { ok: false }; })
        .then((d) => {
          if (d.ok && d.default) setSavedDefault({ ...EMPTY_CARD_FORM, ...d.default });
        })
        .catch(() => { });
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  // QR thumbnails are fetched per card from the QR endpoint, which regenerates
  // the SVG on every request from code+sharerId — always the current URL.
  useEffect(() => {
    cards.forEach((card) => {
      if (qrThumbs[card.id]) return;
      fetch(`/api/admin/contact-cards/${card.id}/qr`)
        .then((r) => (r.ok ? r.text() : null))
        .then((svg) => {
          if (svg) {
            const dataUrl = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
            setQrThumbs((prev) => ({ ...prev, [card.id]: dataUrl }));
          }
        })
        .catch(() => { });
    });
  }, [cards, qrThumbs]);

  const openCreateModal = () => {
    setModalMode("create");
    setCardForm(savedDefault ? { ...EMPTY_CARD_FORM, ...savedDefault } : EMPTY_CARD_FORM);
    setPrefilledFromDefault(!!savedDefault);
    setEditingCardId(null);
    setDataVersion((v) => v + 1);
    setShowModal(true);
  };

  const openEditModal = (card: ContactCard) => {
    setModalMode("edit");
    setEditingCardId(card.id);
    let phonesRaw = "";
    try {
      phonesRaw = (JSON.parse(card.phones || "[]") as Array<{ label?: string; number?: string; type?: string }>)
        .map((p) => `${p.label || "Phone"}|${p.number}|${p.type || "mobile"}`)
        .join("\n");
    } catch { }
    let emailsRaw = "";
    try {
      emailsRaw = (JSON.parse(card.emails || "[]") as Array<{ label?: string; address?: string; type?: string }>)
        .map((e) => `${e.label || "Email"}|${e.address}|${e.type || "work"}`)
        .join("\n");
    } catch { }
    let socialLinksRaw = "";
    try {
      socialLinksRaw = (JSON.parse(card.socialLinks || "[]") as Array<{ label?: string; href?: string }>)
        .map((s) => `${s.label || "Link"}: ${s.href}`)
        .join("\n");
    } catch { }
    setCardForm({
      name: card.name || "",
      role: card.role || "",
      organization: card.organization || "",
      bio: card.bio || "",
      avatar: card.avatar || "",
      phonesRaw,
      emailsRaw,
      officeAddress: card.officeAddress || "",
      websiteUrl: card.websiteUrl || "",
      socialLinksRaw,
      cardLogoUrl: card.cardLogoUrl || "",
      qrCenterIconUrl: card.qrCenterIconUrl || "",
      cardBrandColor: card.cardBrandColor || "",
      footerTextLine1: card.footerTextLine1 || "",
      footerTextLine2: card.footerTextLine2 || "",
    });
    setPrefilledFromDefault(false);
    setDataVersion((v) => v + 1);
    setShowModal(true);
  };

  const closeModal = () => setShowModal(false);

  // ── Default card template handlers ──────────────────────────────────
  // The template is the current form content WITHOUT the name: every card
  // belongs to a different person, so new cards always start with an
  // empty name field.
  const handleSaveAsDefault = async (values: ContactCardFormValues): Promise<boolean> => {
    const rest: Record<string, string> = {};
    for (const [key, value] of Object.entries(values)) {
      if (key !== "name") rest[key] = value;
    }
    try {
      const r = await fetch("/api/admin/contact-cards/default", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rest),
      });
      const d = await r.json();
      if (d.ok) {
        setSavedDefault({ ...EMPTY_CARD_FORM, ...rest } as ContactCardFormValues);
        setPrefilledFromDefault(true);
        setToast({ msg: "Saved as default — new cards will start with this content", type: "success" });
        return true;
      }
      setToast({ msg: d.error || "Failed to save the default", type: "error" });
      return false;
    } catch {
      setToast({ msg: "Network error", type: "error" });
      return false;
    }
  };

  const handleRemoveDefault = async () => {
    try {
      const r = await fetch("/api/admin/contact-cards/default", { method: "DELETE" });
      const d = await r.json();
      if (d.ok) {
        setSavedDefault(null);
        setPrefilledFromDefault(false);
        setCardForm(EMPTY_CARD_FORM);
        setToast({ msg: "Default removed — new cards start empty", type: "success" });
      } else {
        setToast({ msg: d.error || "Failed to remove the default", type: "error" });
      }
    } catch {
      setToast({ msg: "Network error", type: "error" });
    }
  };

  const handleDelete = async (id: string, name: string) => {
    const ok = await confirm({
      title: "Delete contact card",
      message: `Delete the contact card for ${name}? The QR code and public URL stop working immediately.`,
      confirmText: "Delete",
      variant: "danger",
    });
    if (!ok) return;
    try {
      const r = await fetch(`/api/admin/contact-cards/${id}`, { method: "DELETE" });
      const d = await r.json();
      if (d.ok) { setToast({ msg: "Contact card deleted", type: "success" }); load(); }
      else setToast({ msg: d.error || "Failed to delete", type: "error" });
    } catch { setToast({ msg: "Network error", type: "error" }); }
  };

  const getShortUrl = (card: ContactCard): string => {
    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
    const underscoreIdx = card.code.lastIndexOf("_");
    const shortSuffix = underscoreIdx >= 0 ? card.code.substring(underscoreIdx + 1) : card.code;
    if (/^[a-f0-9]{8}$/i.test(shortSuffix)) {
      const firstName = (card.name || "").split(/\s+/)[0] || "";
      const nameSlug = firstName.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12) || "vc";
      return `${siteUrl}/q/${nameSlug}/${shortSuffix}`;
    }
    return `${siteUrl}/contact/${card.code}?sharer_id=${card.sharerId}`;
  };

  const getLongUrl = (card: ContactCard): string => {
    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
    return `${siteUrl}/contact/${card.code}?sharer_id=${card.sharerId}`;
  };

  const handleCopyUrl = async (card: ContactCard) => {
    const url = getShortUrl(card);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(card.id);
      setToast({ msg: "Short URL copied", type: "success" });
      setTimeout(() => setCopiedId(null), 1600);
    } catch { setToast({ msg: "Copy failed", type: "error" }); }
  };

  const handleDownloadQr = (card: ContactCard) => {
    const a = document.createElement("a");
    a.href = `/api/admin/contact-cards/${card.id}/qr`;
    a.download = `contact-card-${card.code}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  if (loading) return <AdminLoading variant={viewMode === "list" ? "table" : "cards"} />;

  const cardColumns: AdminTableColumn<ContactCard>[] = [
    {
      key: "member",
      header: "Team Member",
      width: "240px",
      render: (card) => (
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg overflow-hidden bg-[var(--admin-border-soft,#F1F5F9)] flex items-center justify-center flex-shrink-0">
            {card.avatar ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={card.avatar} alt={card.name} className="w-full h-full object-cover" />
            ) : (
              <UserRound size={16} className="text-[var(--admin-muted-color,#64748B)]" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[14px] font-semibold text-[var(--admin-text-color,#0F172A)] truncate">{card.name}</p>
            <p className="text-[12px] text-[var(--admin-muted-color,#64748B)] truncate">{card.role}</p>
          </div>
        </div>
      ),
    },
    {
      key: "qr",
      header: "QR",
      width: "76px",
      render: (card) => (
        <div className="w-11 h-11 bg-white border border-[var(--admin-border-color,#E2E8F0)] rounded-lg p-0.5 flex items-center justify-center">
          {qrThumbs[card.id] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qrThumbs[card.id]} alt="QR preview" className="w-full h-full" />
          ) : (
            <QrCode size={18} className="text-[var(--admin-muted-color,#64748B)]" />
          )}
        </div>
      ),
    },
    {
      key: "url",
      header: "Short URL",
      render: (card) => (
        <div className="flex items-center gap-1.5 min-w-0 max-w-sm">
          <code className="text-[12px] text-[var(--admin-text-color,#0F172A)] bg-[var(--admin-bg-soft,#F8FAFC)] border border-[var(--admin-border-color,#E2E8F0)] rounded-md px-2 py-1 truncate font-mono flex-1">
            {getShortUrl(card)}
          </code>
          <AdminIconAction
            size="sm"
            tooltip={copiedId === card.id ? "Copied short URL" : "Copy short URL"}
            tone={copiedId === card.id ? "success" : "default"}
            onClick={() => handleCopyUrl(card)}
          >
            {copiedId === card.id ? <Check /> : <Copy />}
          </AdminIconAction>
        </div>
      ),
    },
    {
      key: "created",
      header: "Created",
      width: "120px",
      render: (card) => (
        <span className="text-[13px] text-[var(--admin-muted-color,#64748B)] whitespace-nowrap">
          {new Date(card.createdAt).toLocaleDateString()}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      width: "180px",
      render: (card) => (
        <AdminActionGroup>
          <AdminIconAction tooltip="Edit contact card details" tone="primary" onClick={() => openEditModal(card)}>
            <Pencil />
          </AdminIconAction>
          <AdminIconAction tooltip="Download QR code as SVG" onClick={() => handleDownloadQr(card)}>
            <Download />
          </AdminIconAction>
          <AdminIconLink href={getShortUrl(card)} external tooltip="Open public digital card" tone="primary">
            <LinkIcon />
          </AdminIconLink>
          <AdminIconAction tooltip="Delete contact card" tone="danger" onClick={() => handleDelete(card.id, card.name)}>
            <Trash2 />
          </AdminIconAction>
        </AdminActionGroup>
      ),
    },
  ];

  return (
    <>
      <AdminPageHeader
        title="Contact Cards"
        description="Create + manage hidden, shareable contact cards. Each card has a unique URL + QR code. Edit all contact info directly from here."
        action={
          <div className="flex items-center gap-2">
            <AdminViewModeToggle value={viewMode} onChange={setViewMode} gridTooltip="Detailed card view" listTooltip="Table view" />
            <AdminButton onClick={openCreateModal}><Plus size={14} /> New Contact Card</AdminButton>
          </div>
        }
      />

      {cards.length === 0 ? (
        <AdminEmptyState icon={QrCode} message="No contact cards yet. Click 'New Contact Card' to create one." />
      ) : viewMode === "list" ? (
        <AdminTable rows={cards} columns={cardColumns} getRowKey={(c) => c.id} />
      ) : (
        <div className="space-y-4">
          {cards.map((card) => (
            <div key={card.id} className={`${ADMIN_CARD_ITEM_CLASS} p-4 flex flex-col xl:flex-row xl:items-center gap-4`}>
              <div className="flex items-center gap-3 xl:w-64">
                <div className="w-14 h-14 rounded-lg overflow-hidden bg-[var(--admin-border-soft,#F1F5F9)] flex items-center justify-center flex-shrink-0">
                  {card.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={card.avatar} alt={card.name} className="w-full h-full object-cover" />
                  ) : (
                    <UserRound size={20} className="text-[var(--admin-muted-color,#64748B)]" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-[var(--admin-text-color,#0F172A)] truncate" style={{ fontSize: "1rem" }}>{card.name}</h3>
                  <p className="text-[14px] text-[var(--admin-muted-color,#64748B)] truncate">{card.role}</p>
                </div>
              </div>

              <div className="xl:w-28 xl:h-28 w-20 h-20 bg-white border border-[var(--admin-border-color,#E2E8F0)] rounded-lg p-1 flex items-center justify-center flex-shrink-0">
                {qrThumbs[card.id] ? <img src={qrThumbs[card.id]} alt="QR preview" className="w-full h-full" /> : <QrCode size={32} className="text-[var(--admin-muted-color,#64748B)]" />}
              </div>

              <div className="flex-1 min-w-0">
                <AdminLabel>Short URL (share or print on QR)</AdminLabel>
                <div className="flex items-center gap-2 mt-1">
                  <code className="text-[13px] text-[var(--admin-text-color,#0F172A)] bg-[var(--admin-bg-soft,#F8FAFC)] border border-[var(--admin-border-color,#E2E8F0)] rounded-lg px-2 py-1.5 flex-1 truncate font-mono">{getShortUrl(card)}</code>
                  <AdminIconAction
                    tooltip={copiedId === card.id ? "Copied short URL" : "Copy short URL"}
                    tone={copiedId === card.id ? "success" : "default"}
                    onClick={() => handleCopyUrl(card)}
                    className="border border-[var(--admin-border-color,#E2E8F0)] bg-white flex-shrink-0"
                  >
                    {copiedId === card.id ? <Check /> : <Copy />}
                  </AdminIconAction>
                </div>
                <details className="mt-1.5">
                  <summary className="text-[11px] text-[var(--admin-muted-color,#64748B)] cursor-pointer hover:text-[var(--admin-text-color,#0F172A)] outline-none">Show long URL (with sharer_id secret)</summary>
                  <code className="text-[11px] text-[var(--admin-muted-color,#64748B)] bg-[var(--admin-bg-soft,#F8FAFC)] border border-[var(--admin-border-color,#E2E8F0)] rounded px-1.5 py-1 mt-1 block font-mono break-all">{getLongUrl(card)}</code>
                </details>
                <p className="text-[12px] text-[var(--admin-muted-color,#64748B)] mt-1.5">Created {new Date(card.createdAt).toLocaleDateString()}.</p>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0 flex-wrap">
                <AdminTooltip content="Edit contact card details">
                  <AdminButton variant="secondary" onClick={() => openEditModal(card)}>
                    <Pencil size={14} /> Edit
                  </AdminButton>
                </AdminTooltip>
                <AdminTooltip content="Copy short URL">
                  <AdminButton variant="secondary" onClick={() => handleCopyUrl(card)}>
                    <Copy size={14} /> Copy
                  </AdminButton>
                </AdminTooltip>
                <AdminTooltip content="Download QR code as SVG">
                  <AdminButton variant="secondary" onClick={() => handleDownloadQr(card)}>
                    <Download size={14} /> QR SVG
                  </AdminButton>
                </AdminTooltip>
                <AdminActionGroup className="ml-0.5">
                  <AdminIconLink
                    href={getShortUrl(card)}
                    external
                    tooltip="Open public digital card"
                    tone="primary"
                  >
                    <LinkIcon />
                  </AdminIconLink>
                  <AdminIconAction
                    tooltip="Delete contact card"
                    tone="danger"
                    onClick={() => handleDelete(card.id, card.name)}
                  >
                    <Trash2 />
                  </AdminIconAction>
                </AdminActionGroup>
              </div>
            </div>
          ))}
        </div>
      )}

      <ContactCardFormModal
        open={showModal}
        mode={modalMode}
        editingCardId={editingCardId}
        initialValues={cardForm}
        dataVersion={dataVersion}
        prefilledFromDefault={modalMode === "create" && prefilledFromDefault}
        onSaveAsDefault={handleSaveAsDefault}
        onRemoveDefault={() => void handleRemoveDefault()}
        onClose={closeModal}
        onSaved={(msg) => {
          setToast({ msg, type: "success" });
          closeModal();
          load();
        }}
        onError={(msg) => setToast({ msg, type: "error" })}
      />

      {ConfirmDialog}
      {toast && <AdminToast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
    </>
  );
}
