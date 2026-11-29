"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import NextLink from "next/link";
import { Controller, useWatch } from "react-hook-form";
import { Plus, Trash2, Download, Loader2, QrCode, Link as LinkIcon, UserRound, Copy, Check, Pencil, Save, X, Globe, PenLine, FolderOpen, Search } from "lucide-react";
import {
  AdminPageHeader, AdminButton, AdminLoading, AdminEmptyState, AdminToast, AdminModal, AdminInput, AdminTextarea, AdminLabel,
  AdminActionGroup, AdminIconAction, AdminIconLink, AdminTooltip, AdminViewModeToggle, useAdminViewMode,
} from "@/components/admin/ui";
import { UploadField } from "@/components/admin/UploadField";
import { PhoneListEditor, EmailListEditor, SocialListEditor } from "@/components/admin/ContactListEditor";
import { AffiliationEditor } from "@/components/admin/AffiliationEditor";
import { QrStyleEditor } from "@/components/admin/QrStyleEditor";
import { DEFAULT_SECTION_TITLES, SECTION_TITLE_MAX, sectionTitlesToFields } from "@/lib/section-titles";
import { affiliationsToRaw, describeAffiliation, parseAffiliations } from "@/lib/affiliations";
import { useConfirm } from "@/components/admin/ConfirmDialog";
import { useResettableForm } from "@/lib/hooks/use-resettable-form";
import { confirmDiscardIfDirty } from "@/lib/hooks/use-unsaved-changes";
import { applyServerErrors } from "@/lib/form-helpers";
import { splitOfficeAddress, joinOfficeAddress } from "@/lib/office-address";
import { contactCardSchema, type ContactCardFormValues } from "@/lib/schemas/admin-crud";

type ContactCard = {
  id: string;
  name: string;
  isDraft: boolean;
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
  organizationUrl: string | null;
  affiliations: string | null;
  cardLogoUrl: string | null;
  qrCenterIconUrl: string | null;
  qrStyle: string | null;
  sectionTitles: string | null;
  cardBrandColor: string | null;
  footerTextLine1: string | null;
  footerTextLine2: string | null;
  createdAt: string;
  updatedAt: string;
};

/** One clean, spaced block of the editor form (heading + short hint + fields). */
function FormSection({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-[var(--admin-border-color,#E2E8F0)] bg-[var(--admin-card-bg,#FFF)] p-3 sm:p-6 min-w-0">
      <div className="mb-5">
        <h3 className="text-[15px] font-semibold text-[var(--admin-text-color,#0F172A)]">{title}</h3>
        {description && <p className="mt-1 text-[13px] text-[var(--admin-muted-color,#64748B)]">{description}</p>}
      </div>
      <div className="space-y-5">{children}</div>
    </section>
  );
}

const EMPTY_CARD_FORM: ContactCardFormValues = {
  name: "",
  role: "",
  organization: "",
  organizationUrl: "",
  affiliationsRaw: "",
  bio: "",
  avatar: "",
  phonesRaw: "",
  emailsRaw: "",
  officeAddress: "",
  websiteUrl: "",
  socialLinksRaw: "",
  cardLogoUrl: "",
  qrCenterIconUrl: "",
  qrStyleRaw: "",
  titleRoles: "",
  titlePhone: "",
  titleEmail: "",
  titleOffice: "",
  cardBrandColor: "",
  footerTextLine1: "",
  footerTextLine2: "",
};

const CARD_FIELDS = [
  "name", "role", "organization", "organizationUrl", "affiliationsRaw", "bio", "avatar", "phonesRaw", "emailsRaw",
  "officeAddress", "websiteUrl", "socialLinksRaw", "cardLogoUrl",
  "qrCenterIconUrl", "qrStyleRaw", "titleRoles", "titlePhone", "titleEmail", "titleOffice",
  "cardBrandColor", "footerTextLine1", "footerTextLine2",
] as const;

function buildContactCardPayload(values: ContactCardFormValues, isDraft?: boolean) {
  // phones/emails/socials are sent as the raw textarea strings — the API
  // normalizes them into the JSON arrays stored on the card. isDraft is
  // omitted entirely when undefined so a normal "Save Changes" keeps the
  // card's current draft/published state.
  return {
    name: values.name,
    role: values.role,
    organization: values.organization,
    organizationUrl: values.organizationUrl,
    affiliationsRaw: values.affiliationsRaw,
    bio: values.bio,
    avatar: values.avatar,
    phonesRaw: values.phonesRaw,
    emailsRaw: values.emailsRaw,
    officeAddress: values.officeAddress,
    websiteUrl: values.websiteUrl,
    socialLinksRaw: values.socialLinksRaw,
    cardLogoUrl: values.cardLogoUrl,
    qrCenterIconUrl: values.qrCenterIconUrl,
    qrStyleRaw: values.qrStyleRaw,
    titleRoles: values.titleRoles,
    titlePhone: values.titlePhone,
    titleEmail: values.titleEmail,
    titleOffice: values.titleOffice,
    cardBrandColor: values.cardBrandColor,
    footerTextLine1: values.footerTextLine1,
    footerTextLine2: values.footerTextLine2,
    ...(isDraft === undefined ? {} : { isDraft }),
  };
}

function ContactCardFormModal({
  open,
  mode,
  editingCardId,
  editingCardCode,
  editingIsDraft,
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
  /** The saved card's short code (names the downloaded QR file). */
  editingCardCode: string;
  editingIsDraft: boolean;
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
      editingCardCode={editingCardCode}
      editingIsDraft={editingIsDraft}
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
  editingCardCode,
  editingIsDraft,
  initialValues,
  dataVersion,
  prefilledFromDefault,
  onRemoveDefault,
  onClose,
  onSaved,
  onError,
}: {
  mode: "create" | "edit";
  editingCardId: string | null;
  editingCardCode: string;
  /** Whether the card being edited is currently a draft (false in create mode). */
  editingIsDraft: boolean;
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

  // What the QR preview needs from the form (so it follows unsaved edits).
  const watchedName = useWatch({ control, name: "name" }) ?? "";
  const watchedIcon = useWatch({ control, name: "qrCenterIconUrl" }) ?? "";

  const handleBeforeClose = () => (saving ? false : confirmDiscardIfDirty(isDirty, confirm, "contact card"));
  const requestClose = async () => {
    if (saving) return;
    if (await handleBeforeClose()) onClose();
  };

  // Shared save path: POST (create) or PUT (edit). `isDraftFlag` drives the
  // draft/published transition:
  //   true   → save as draft (skips validation — a draft may be empty)
  //   false  → publish (validated: the name is required)
  //   undefined → keep the card's current state (normal "Save Changes")
  const saveCard = async (values: ContactCardFormValues, isDraftFlag?: boolean) => {
    setSaving(true);
    try {
      const payload = buildContactCardPayload(values, isDraftFlag);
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
      const msg =
        mode === "create"
          ? isDraftFlag
            ? "Draft saved — find it under Drafts in the left menu"
            : "Contact card created"
          : isDraftFlag === false
            ? "Contact card published — the public URL and QR are now live"
            : isDraftFlag === true
              ? "Draft updated"
              : "Contact card saved";
      onSaved(msg);
    } catch {
      onError("Network error");
      setSaving(false);
    }
  };

  // Normal validated save. The primary button doubles as "Publish" when
  // editing a draft — it must transition isDraft → false; a normal "Save
  // Changes" on a published card keeps the state (undefined).
  const onValid = async (values: ContactCardFormValues) => {
    await saveCard(values, mode === "edit" && editingIsDraft ? false : undefined);
  };

  // "Save draft" skips validation on purpose — a draft is a work-in-progress
  // save where every field (including the name) may still be empty.
  const saveDraft = () => {
    if (saving) return;
    void saveCard(getValues(), true);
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
      bodyClassName="p-4 sm:p-6 space-y-4 overflow-y-auto bg-[var(--admin-bg,#F8FAFC)]"
      footer={
        <>
          <AdminButton variant="secondary" onClick={() => void requestClose()} disabled={saving}>Cancel</AdminButton>
          {/* Draft saves skip validation (a draft may be empty); publishing
              and normal saves go through the validated form submit. */}
          {(mode === "create" || editingIsDraft) && (
            <AdminButton variant="outline" onClick={saveDraft} disabled={saving} title="Save without publishing — continue any time from Drafts in the left menu">
              <PenLine size={14} /> Save draft
            </AdminButton>
          )}
          <AdminButton type="submit" form="contact-card-modal-form" loading={saving}>
            <Save size={14} />{" "}
            {mode === "create"
              ? "Create Card"
              : editingIsDraft
                ? "Publish"
                : "Save Changes"}
          </AdminButton>
        </>
      }
    >
      <form id="contact-card-modal-form" noValidate onSubmit={handleSubmit(onValid)} className="space-y-5">
        {mode === "create" && prefilledFromDefault && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-lg bg-[var(--admin-primary-light,#003CBE12)] border border-[var(--admin-border-color,#E2E8F0)]">
            <p className="text-[13px] text-[var(--admin-text-secondary,#334155)] m-0">
              Prefilled from your saved default — just type the team member&apos;s name and adjust anything else.
            </p>
            <AdminButton variant="ghost" onClick={onRemoveDefault} className="flex-shrink-0 !px-2.5 !py-1.5 text-[12px]">
              <X size={13} /> Remove default
            </AdminButton>
          </div>
        )}
        <FormSection title="Team Member" description="Who this card is for.">
          <div className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <AdminInput label="Team member name *" error={errors.name?.message} placeholder="e.g. Brijesh Menon" autoFocus {...register("name")} />
              <AdminInput label="Role / job title" error={errors.role?.message} placeholder="e.g. Creative Director" {...register("role")} />
            </div>
            <p className="text-[12px] text-[var(--admin-muted-color,#64748B)] -mt-3">Free text — the name becomes the card headline, the short link and the saved contact file name.</p>
            <Controller
              name="avatar"
              control={control}
              render={({ field }) => (
                <UploadField label="Team photo (avatar)" value={field.value} onChange={field.onChange} error={errors.avatar?.message} />
              )}
 />
            <p className="text-[12px] text-[var(--admin-muted-color,#64748B)] -mt-3">Shown as the round photo on the public card and embedded in the saved contact (.vcf).</p>
          </div>
        </FormSection>

        <FormSection title="Organization &amp; Bio" description="The company name, its website and a short introduction.">
          <div className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <AdminInput label="Organization (shown under role on the card)" error={errors.organization?.message} placeholder="V-Chitra Pvt. Ltd." {...register("organization")} />
              <AdminInput label="Organization website (optional)" error={errors.organizationUrl?.message} placeholder="https://v-chitra.com" {...register("organizationUrl")} />
            </div>
            <p className="text-[12px] text-[var(--admin-muted-color,#64748B)] -mt-3">With a website, the organization name on the card becomes a link to it.</p>
            <AdminTextarea label="Bio (full description)" error={errors.bio?.message} placeholder="Short bio paragraph shown on the contact card..." rows={4} {...register("bio")} />
          </div>
        </FormSection>

        <FormSection title="More Roles &amp; Organizations" description="Another role at another organization? Add it here, each with its own website.">
          <AdminInput label={`Heading on the card (default: ${DEFAULT_SECTION_TITLES.roles})`} error={errors.titleRoles?.message} placeholder={DEFAULT_SECTION_TITLES.roles} maxLength={SECTION_TITLE_MAX} {...register("titleRoles")} />
          <Controller
            name="affiliationsRaw"
            control={control}
            render={({ field }) => (
              <AffiliationEditor value={field.value ?? ""} onChange={field.onChange} error={errors.affiliationsRaw?.message} />
            )}
          />
        </FormSection>

        <FormSection title="Phone Numbers" description="Choose the type, then type the number.">
          <AdminInput label={`Heading on the card (default: ${DEFAULT_SECTION_TITLES.phone})`} error={errors.titlePhone?.message} placeholder={DEFAULT_SECTION_TITLES.phone} maxLength={SECTION_TITLE_MAX} {...register("titlePhone")} />
          <Controller
            name="phonesRaw"
            control={control}
            render={({ field }) => (
              <PhoneListEditor value={field.value ?? ""} onChange={field.onChange} error={errors.phonesRaw?.message} />
            )}
          />
        </FormSection>

        <FormSection title="Email Addresses" description="Choose the type, then type the email address.">
          <AdminInput label={`Heading on the card (default: ${DEFAULT_SECTION_TITLES.email})`} error={errors.titleEmail?.message} placeholder={DEFAULT_SECTION_TITLES.email} maxLength={SECTION_TITLE_MAX} {...register("titleEmail")} />
          <Controller
            name="emailsRaw"
            control={control}
            render={({ field }) => (
              <EmailListEditor value={field.value ?? ""} onChange={field.onChange} error={errors.emailsRaw?.message} />
            )}
          />
        </FormSection>

        <FormSection title="Office &amp; Web" description="Address, website and social media links.">
          <div className="space-y-4">
            <AdminInput label={`Heading on the card (default: ${DEFAULT_SECTION_TITLES.office})`} error={errors.titleOffice?.message} placeholder={DEFAULT_SECTION_TITLES.office} maxLength={SECTION_TITLE_MAX} {...register("titleOffice")} />
            <Controller
              name="officeAddress"
              control={control}
              render={({ field }) => {
                const { address, mapsUrl } = splitOfficeAddress(field.value);
                return (
                  <div className="space-y-4">
                    <AdminTextarea
                      label="Office Address (multi-line)"
                      error={errors.officeAddress?.message}
                      placeholder={"Jhamsikhel, Lalitpur\nKathmandu, Nepal"}
                      rows={2}
                      value={address}
                      onChange={(e) => field.onChange(joinOfficeAddress(e.target.value, mapsUrl))}
                      onBlur={field.onBlur}
                    />
                    <div>
                      <AdminInput
                        label="Google Maps link (optional)"
                        placeholder="https://maps.app.goo.gl/..."
                        value={mapsUrl}
                        onChange={(e) => field.onChange(joinOfficeAddress(address, e.target.value))}
                        onBlur={field.onBlur}
                      />
                      <p className="mt-1.5 text-[12px] text-[var(--admin-muted-color,#64748B)]">
                        Paste the link from Google Maps (Share → Copy link). The &quot;Get Directions&quot; button opens it. Leave empty to search by the address above.
                      </p>
                    </div>
                  </div>
                );
              }}
            />
            <AdminInput label="Personal Website URL" error={errors.websiteUrl?.message} placeholder="https://v-chitra.com" {...register("websiteUrl")} />
            <div>
              <AdminLabel>Social Links</AdminLabel>
              <Controller
                name="socialLinksRaw"
                control={control}
                render={({ field }) => (
                  <SocialListEditor value={field.value ?? ""} onChange={field.onChange} error={errors.socialLinksRaw?.message} />
                )}
              />
            </div>
          </div>
        </FormSection>

        <FormSection title="Branding &amp; Card Customization" description="Logo, QR icon, colour and footer text.">
          <div className="space-y-4">
            <Controller
              name="cardLogoUrl"
              control={control}
              render={({ field }) => (
                <UploadField label="Logo" value={field.value} onChange={field.onChange} error={errors.cardLogoUrl?.message} />
              )}
            />
            <p className="text-[12px] text-[var(--admin-muted-color,#64748B)] -mt-3">Shown in the top-left of the contact card. Leave empty to use the global agency logo.</p>
            <Controller
              name="qrCenterIconUrl"
              control={control}
              render={({ field }) => (
                <UploadField label="QR Center Icon (PNG or SVG)" value={field.value} onChange={field.onChange} error={errors.qrCenterIconUrl?.message} />
              )}
            />
            <p className="text-[12px] text-[var(--admin-muted-color,#64748B)] -mt-3">Embedded in the center of the QR code SVG. Leave empty to use the global agency logo.</p>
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
            <p className="text-[12px] text-[var(--admin-muted-color,#64748B)] -mt-3">Used for buttons, icons, role text, and section labels on the card. Default is #c08ab4.</p>
            <div className="grid md:grid-cols-2 gap-4">
              <AdminInput label="Footer Text Line 1" error={errors.footerTextLine1?.message} placeholder="V-Chitra (defaults to site name)" {...register("footerTextLine1")} />
              <AdminInput label="Footer Text Line 2" error={errors.footerTextLine2?.message} placeholder="Powered by V-Chitra" {...register("footerTextLine2")} />
            </div>
          </div>
        </FormSection>

        {/* QR code: colors, center icon shape + size, live image preview, PNG/SVG download. */}
        <div id="qr-code-section">
          <FormSection title="QR Code" description="Change the colors and the center icon of this card's QR code. The picture updates as you edit.">
            <Controller
              name="qrStyleRaw"
              control={control}
              render={({ field }) => (
                <QrStyleEditor
                  value={field.value ?? ""}
                  onChange={field.onChange}
                  cardId={mode === "edit" ? editingCardId : null}
                  cardCode={editingCardCode}
                  cardName={watchedName}
                  iconUrl={watchedIcon}
                />
              )}
            />
          </FormSection>
        </div>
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
  // Whether the card in the editor is a draft — decides between the
  // "Publish" and "Save Changes" primary buttons.
  const [editingIsDraft, setEditingIsDraft] = useState(false);
  const [dataVersion, setDataVersion] = useState(0);

  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useAdminViewMode("contact-cards", "grid");
  const { confirm, ConfirmDialog } = useConfirm();

  const [qrThumbs, setQrThumbs] = useState<Record<string, string>>({});
  // The card whose QR code is shown large in the preview window (click a QR picture to open it).
  const [qrPreviewCard, setQrPreviewCard] = useState<ContactCard | null>(null);

  // The saved "default card template" (loaded once) — prefills the
  // "New Contact Card" editor so repeated cards start from the studio's
  // standard content instead of a blank form.
  const [savedDefault, setSavedDefault] = useState<ContactCardFormValues | null>(null);
  const [prefilledFromDefault, setPrefilledFromDefault] = useState(false);
  const [query, setQuery] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    setQrThumbs({});
    fetch("/api/admin/contact-cards")
      .then(async (r) => { const t = await r.text(); return t && t.trim() ? JSON.parse(t) : { ok: false }; })
      .then((c) => {
        if (c.ok) setCards(c.cards || []);
        window.dispatchEvent(new Event("cc:cards-changed"));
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
    setEditingIsDraft(false);
    setDataVersion((v) => v + 1);
    setShowModal(true);
  };

  // `focus: "qr"` ("Edit QR" button) opens the editor already scrolled to the QR Code section.
  const openEditModal = (card: ContactCard, focus?: "qr") => {
    const titleFields = sectionTitlesToFields(card.sectionTitles);
    setModalMode("edit");
    setEditingCardId(card.id);
    setEditingIsDraft(card.isDraft);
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
      organizationUrl: card.organizationUrl || "",
      affiliationsRaw: affiliationsToRaw(card.affiliations),
      bio: card.bio || "",
      avatar: card.avatar || "",
      phonesRaw,
      emailsRaw,
      officeAddress: card.officeAddress || "",
      websiteUrl: card.websiteUrl || "",
      socialLinksRaw,
      cardLogoUrl: card.cardLogoUrl || "",
      qrCenterIconUrl: card.qrCenterIconUrl || "",
      qrStyleRaw: card.qrStyle || "",
      titleRoles: titleFields.roles,
      titlePhone: titleFields.phone,
      titleEmail: titleFields.email,
      titleOffice: titleFields.office,
      cardBrandColor: card.cardBrandColor || "",
      footerTextLine1: card.footerTextLine1 || "",
      footerTextLine2: card.footerTextLine2 || "",
    });
    setPrefilledFromDefault(false);
    setDataVersion((v) => v + 1);
    setShowModal(true);
    if (focus === "qr") {
      // The editor opens in the next render; wait a moment, then bring the QR section into view.
      window.setTimeout(() => document.getElementById("qr-code-section")?.scrollIntoView({ block: "start", behavior: "smooth" }), 450);
    }
  };

  const closeModal = () => setShowModal(false);

  // Opened from the Drafts page ("Continue editing"): /superadmin/contact-cards?edit=<id>
  const editParamHandled = useRef(false);
  useEffect(() => {
    if (loading || editParamHandled.current) return;
    editParamHandled.current = true;
    const id = new URLSearchParams(window.location.search).get("edit");
    if (!id) return;
    window.history.replaceState(null, "", window.location.pathname);
    const card = cards.find((c) => c.id === id);
    if (!card) return;
    // Deferred to a macrotask so the effect body doesn't synchronously call setState.
    const timer = window.setTimeout(() => openEditModal(card), 0);
    return () => window.clearTimeout(timer);
  }, [loading, cards]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const handleDownloadQr = (card: ContactCard, format: "svg" | "png" = "svg") => {
    const a = document.createElement("a");
    a.href = `/api/admin/contact-cards/${card.id}/qr${format === "png" ? "?format=png&size=1024" : ""}`;
    a.download = `contact-card-${card.code}.${format}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  if (loading) return <AdminLoading variant={viewMode === "list" ? "table" : "cards"} />;

  // Published cards drive the main list; drafts get their own panel below.
  const publishedCards = cards.filter((c) => !c.isDraft);
  const draftCards = cards.filter((c) => c.isDraft);
  const q = query.trim().toLowerCase();
  const visibleCards = q
    ? publishedCards.filter((c) => `${c.name} ${c.role} ${c.organization || ""} ${parseAffiliations(c.affiliations).map(describeAffiliation).join(" ")}`.toLowerCase().includes(q))
    : publishedCards;

  return (
    <>
      <AdminPageHeader
        title="Contact Cards"
        description="Create digital contact cards, share them with a link or QR code, and keep every detail up to date."
        action={
          <div className="flex items-center gap-2">
            <AdminViewModeToggle value={viewMode} onChange={setViewMode} gridTooltip="Detailed card view" listTooltip="Table view" />
            <AdminButton onClick={openCreateModal}><Plus size={14} /> New Contact Card</AdminButton>
          </div>
        }
      />

      {cards.length > 0 && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
            <div className="rounded-2xl border border-[var(--admin-border-color,#E2E8F0)] bg-white p-5 flex items-center gap-4 ">
              <div className="w-12 h-12 rounded-xl bg-[var(--admin-primary,#003CBE)]/[0.08] flex items-center justify-center">
                <QrCode size={22} className="text-[var(--admin-primary,#003CBE)]" />
              </div>
              <div>
                <p className="text-[26px] font-bold leading-none text-[var(--admin-text-color,#0F172A)]">{cards.length}</p>
                <p className="text-[13px] text-[var(--admin-muted-color,#64748B)] mt-1">Total cards</p>
              </div>
            </div>
            <div className="rounded-2xl border border-[var(--admin-border-color,#E2E8F0)] bg-white p-5 flex items-center gap-4 ">
              <div className="w-12 h-12 rounded-xl bg-emerald-50 flex items-center justify-center">
                <Globe size={22} className="text-emerald-600" />
              </div>
              <div>
                <p className="text-[26px] font-bold leading-none text-[var(--admin-text-color,#0F172A)]">{publishedCards.length}</p>
                <p className="text-[13px] text-[var(--admin-muted-color,#64748B)] mt-1">Live &amp; shareable</p>
              </div>
            </div>
            <NextLink
              href="/superadmin/drafts"
              className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-5 flex items-center gap-4 hover:bg-slate-100 transition-colors"
            >
              <div className="w-12 h-12 rounded-xl bg-slate-200 flex items-center justify-center">
                <FolderOpen size={22} className="text-slate-500" />
              </div>
              <div className="flex-1">
                <p className="text-[26px] font-bold leading-none text-slate-600">{draftCards.length}</p>
                <p className="text-[13px] text-slate-500 mt-1">Drafts waiting</p>
              </div>
              <span className="text-[13px] font-medium text-[var(--admin-primary,#003CBE)]">Open →</span>
            </NextLink>
          </div>

          <div className="relative mb-5 max-w-md">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--admin-muted-soft,#94A3B8)] pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name or role…"
              aria-label="Search contact cards"
              className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[var(--admin-border-color,#E2E8F0)] bg-white text-[14px] text-[var(--admin-text-color,#0F172A)] placeholder-[var(--admin-muted-soft,#94A3B8)] focus:outline-none focus:ring-2 focus:ring-[var(--admin-primary,#003CBE)]/15 focus:border-[var(--admin-primary,#003CBE)]/40"
            />
          </div>
        </>
      )}

      {cards.length === 0 ? (
        <AdminEmptyState icon={QrCode} message="No contact cards yet. Click 'New Contact Card' to create one — or 'Save draft' in the editor to come back later." />
      ) : publishedCards.length === 0 ? (
        <AdminEmptyState icon={QrCode} message="No published cards yet — your drafts are in Drafts (left menu)." />
      ) : visibleCards.length === 0 ? (
        <AdminEmptyState icon={Search} message={`No cards match "${query.trim()}"`} />
      ) : viewMode === "list" ? (
        <div className="rounded-2xl border border-[var(--admin-border-color,#E2E8F0)] bg-white  divide-y divide-[var(--admin-border-color,#E2E8F0)] overflow-hidden">
          {visibleCards.map((card) => (
            <div key={card.id} className="flex flex-col lg:flex-row lg:items-center gap-4 px-5 py-4 hover:bg-slate-50/70 transition-colors">
              <div className="flex items-center gap-3.5 lg:w-72 min-w-0">
                <div className="w-12 h-12 rounded-full overflow-hidden bg-[var(--admin-border-soft,#F1F5F9)] flex items-center justify-center flex-shrink-0">
                  {card.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={card.avatar} alt={card.name} className="w-full h-full object-cover" />
                  ) : (
                    <UserRound size={20} className="text-[var(--admin-muted-color,#64748B)]" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-[var(--admin-text-color,#0F172A)] truncate">{card.name}</p>
                  <p className="text-[13px] text-[var(--admin-muted-color,#64748B)] truncate">{card.role || "No role added"}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setQrPreviewCard(card)}
                title="Click to see the QR code larger"
                aria-label={`Preview the QR code of ${card.name}`}
                className="w-14 h-14 rounded-lg border border-[var(--admin-border-color,#E2E8F0)] bg-white p-1 flex items-center justify-center flex-shrink-0 cursor-zoom-in hover:border-[var(--admin-primary,#003CBE)] hover:shadow-md transition"
              >
                {qrThumbs[card.id] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={qrThumbs[card.id]} alt="QR code" className="w-full h-full" />
                ) : (
                  <QrCode size={22} className="text-[var(--admin-muted-color,#64748B)]" />
                )}
              </button>

              <div className="flex items-center gap-2 flex-1 min-w-0">
                <code className="text-[13px] text-[var(--admin-text-secondary,#334155)] bg-[var(--admin-bg,#F4F6FB)] rounded-lg px-3 py-2 flex-1 truncate font-mono">
                  {getShortUrl(card)}
                </code>
                <AdminIconAction
                  tooltip={copiedId === card.id ? "Copied!" : "Copy link"}
                  tone={copiedId === card.id ? "success" : "default"}
                  onClick={() => handleCopyUrl(card)}
                  className="flex-shrink-0"
                >
                  {copiedId === card.id ? <Check /> : <Copy />}
                </AdminIconAction>
              </div>

              <div className="flex items-center gap-2 flex-shrink-0">
                <AdminButton onClick={() => openEditModal(card)}>
                  <Pencil size={14} /> Edit
                </AdminButton>
                <AdminActionGroup>
                  <AdminIconAction tooltip="Edit QR code" onClick={() => openEditModal(card, "qr")}>
                    <QrCode />
                  </AdminIconAction>
                  <AdminIconAction tooltip="Download QR code" onClick={() => handleDownloadQr(card)}>
                    <Download />
                  </AdminIconAction>
                  <AdminIconLink href={getShortUrl(card)} external tooltip="Open public card" tone="primary">
                    <LinkIcon />
                  </AdminIconLink>
                  <AdminIconAction tooltip="Delete contact card" tone="danger" onClick={() => handleDelete(card.id, card.name)}>
                    <Trash2 />
                  </AdminIconAction>
                </AdminActionGroup>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid gap-5 grid-cols-1 md:grid-cols-2 2xl:grid-cols-3">
          {visibleCards.map((card) => (
            <div
              key={card.id}
              className="flex flex-col min-w-0 rounded-2xl border border-[var(--admin-border-color,#E2E8F0)] bg-[var(--admin-card-bg,#FFF)]  hover:border-[var(--admin-primary,#003CBE)]/40 transition-colors"
            >
              {/* Who */}
              <div className="flex items-center gap-3 sm:gap-4 p-4 sm:p-5 min-w-0">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full overflow-hidden bg-[var(--admin-border-soft,#F1F5F9)] flex items-center justify-center flex-shrink-0">
                  {card.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={card.avatar} alt={card.name} className="w-full h-full object-cover" />
                  ) : (
                    <UserRound size={24} className="text-[var(--admin-muted-color,#64748B)]" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-[17px] font-semibold text-[var(--admin-text-color,#0F172A)] truncate">{card.name}</h3>
                  <p className="text-[14px] text-[var(--admin-muted-color,#64748B)] truncate">{card.role || "No role added"}</p>
                </div>
                <AdminActionGroup>
                  <AdminIconAction tooltip="Delete contact card" tone="danger" onClick={() => handleDelete(card.id, card.name)}>
                    <Trash2 />
                  </AdminIconAction>
                </AdminActionGroup>
              </div>

              {/* QR + share link */}
              <div className="flex items-center gap-3 sm:gap-4 px-4 sm:px-5 pb-5 min-w-0">
                <button
                  type="button"
                  onClick={() => setQrPreviewCard(card)}
                  title="Click to see the QR code larger"
                  aria-label={`Preview the QR code of ${card.name}`}
                  className="w-20 h-20 sm:w-28 sm:h-28 bg-white border border-[var(--admin-border-color,#E2E8F0)] rounded-xl p-1.5 flex items-center justify-center flex-shrink-0 cursor-zoom-in hover:border-[var(--admin-primary,#003CBE)] hover:shadow-md transition"
                >
                  {qrThumbs[card.id] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={qrThumbs[card.id]} alt="QR code" className="w-full h-full" />
                  ) : (
                    <QrCode size={32} className="text-[var(--admin-muted-color,#64748B)]" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-medium uppercase tracking-wide text-[var(--admin-muted-color,#64748B)] mb-1.5">Share link</p>
                  <div className="flex items-center gap-2">
                    <code className="text-[13px] text-[var(--admin-text-color,#0F172A)] bg-[var(--admin-bg-soft,#F8FAFC)] border border-[var(--admin-border-color,#E2E8F0)] rounded-lg px-2.5 py-2 flex-1 truncate font-mono">
                      {getShortUrl(card)}
                    </code>
                    <AdminIconAction
                      tooltip={copiedId === card.id ? "Copied!" : "Copy link"}
                      tone={copiedId === card.id ? "success" : "default"}
                      onClick={() => handleCopyUrl(card)}
                      className="border border-[var(--admin-border-color,#E2E8F0)] bg-white flex-shrink-0"
                    >
                      {copiedId === card.id ? <Check /> : <Copy />}
                    </AdminIconAction>
                  </div>
                  <details className="mt-2">
                    <summary className="text-[12px] text-[var(--admin-muted-color,#64748B)] cursor-pointer hover:text-[var(--admin-text-color,#0F172A)] outline-none">
                      Show long link (with secret code)
                    </summary>
                    <code className="text-[11px] text-[var(--admin-muted-color,#64748B)] bg-[var(--admin-bg-soft,#F8FAFC)] border border-[var(--admin-border-color,#E2E8F0)] rounded px-1.5 py-1 mt-1.5 block font-mono break-all">
                      {getLongUrl(card)}
                    </code>
                  </details>
                </div>
              </div>

              {/* Actions */}
              <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-[var(--admin-border-color,#E2E8F0)] bg-[var(--admin-border-soft,#F1F5F9)]/50 rounded-b-2xl px-4 sm:px-5 py-3.5">
                <AdminButton onClick={() => openEditModal(card)}>
                  <Pencil size={14} /> Edit
                </AdminButton>
                <AdminButton variant="secondary" onClick={() => openEditModal(card, "qr")}>
                  <QrCode size={14} /> Edit QR
                </AdminButton>
                <AdminButton variant="secondary" onClick={() => handleDownloadQr(card)}>
                  <Download size={14} /> Download QR
                </AdminButton>
                <AdminTooltip content="Open the public digital card">
                  <a
                    href={getShortUrl(card)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-medium text-[var(--admin-primary,#003CBE)] hover:bg-[var(--admin-primary,#003CBE)]/[0.06] transition-colors"
                  >
                    <LinkIcon size={14} /> Open card
                  </a>
                </AdminTooltip>
                <span className="w-full sm:w-auto sm:ml-auto text-[12px] text-[var(--admin-muted-color,#64748B)]">
                  Created {new Date(card.createdAt).toLocaleDateString()}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <ContactCardFormModal
        open={showModal}
        mode={modalMode}
        editingCardId={editingCardId}
        editingCardCode={cards.find((c) => c.id === editingCardId)?.code ?? ""}
        editingIsDraft={editingIsDraft}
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

      {/* Large QR preview: opens when a QR picture in the list is clicked. */}
      <AdminModal
        open={!!qrPreviewCard}
        onClose={() => setQrPreviewCard(null)}
        title={qrPreviewCard ? `QR code — ${qrPreviewCard.name || "Contact card"}` : "QR code"}
        size="sm"
        bodyClassName="p-4 sm:p-6 space-y-4 overflow-y-auto"
        footer={
          qrPreviewCard ? (
            <>
              <AdminButton variant="secondary" onClick={() => setQrPreviewCard(null)}>Close</AdminButton>
              <AdminButton
                variant="outline"
                onClick={() => {
                  const c = qrPreviewCard;
                  setQrPreviewCard(null);
                  openEditModal(c, "qr");
                }}
              >
                <Pencil size={14} /> Edit QR
              </AdminButton>
              <AdminButton variant="outline" onClick={() => handleDownloadQr(qrPreviewCard, "svg")}>
                <Download size={14} /> SVG
              </AdminButton>
              <AdminButton onClick={() => handleDownloadQr(qrPreviewCard, "png")}>
                <Download size={14} /> Download PNG
              </AdminButton>
            </>
          ) : undefined
        }
      >
        {qrPreviewCard && (
          <>
            <QrPreviewImage key={qrPreviewCard.id} cardId={qrPreviewCard.id} name={qrPreviewCard.name} />
            <code className="block break-all rounded-lg border border-[var(--admin-border-color,#E2E8F0)] bg-[var(--admin-bg-soft,#F8FAFC)] px-3 py-2 text-center text-[12px] text-[var(--admin-text-secondary,#334155)]">
              {getShortUrl(qrPreviewCard)}
            </code>
            <p className="text-center text-[12px] text-[var(--admin-muted-color,#64748B)]">
              Want other colors or a different center icon? Use <strong>Edit QR</strong>.
            </p>
          </>
        )}
      </AdminModal>

      {ConfirmDialog}
      {toast && <AdminToast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
    </>
  );
}

/** The QR code as a large picture (drawn by the server in the card's saved style). */
function QrPreviewImage({ cardId, name }: { cardId: string; name: string }) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[340px] rounded-2xl border border-[var(--admin-border-color,#E2E8F0)] bg-white p-3">
      {state === "loading" && (
        <span className="absolute inset-0 flex items-center justify-center" aria-label="Drawing the QR code">
          <Loader2 size={28} className="animate-spin text-[var(--admin-primary,#003CBE)]" />
        </span>
      )}
      {state === "error" ? (
        <p role="alert" className="flex h-full items-center justify-center text-center text-[13px] font-medium text-[var(--admin-danger,#EF4444)]">
          Could not draw the QR code. Please close this window and try again.
        </p>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/admin/contact-cards/${cardId}/qr?format=png&size=720`}
          alt={`QR code of ${name}`}
          onLoad={() => setState("ready")}
          onError={() => setState("error")}
          className={`h-full w-full object-contain transition-opacity ${state === "ready" ? "opacity-100" : "opacity-0"}`}
        />
      )}
    </div>
  );
}
