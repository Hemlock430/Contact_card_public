"use client";

/**
 * The fields of the "New / Edit vCard" form, laid out as four short tabs
 * instead of one long scrolling page:
 *
 *   Profile   — name, role, photo, bio
 *   Work      — organization (+ website) and the "More roles & organizations" list
 *   Contact   — phone numbers, emails, office address, website, social links
 *   Branding  — logo, QR center icon, brand color, footer text
 *
 * The heading each block shows on the public card can be renamed right next to the block
 * ("Heading on the vCard", at the top-right of Phone numbers, Email addresses, Office and
 * More roles & organizations).
 *
 * Every panel stays mounted (the inactive ones are only hidden), so nothing typed on
 * one tab is ever lost or re-initialised by switching to another. A red dot on a tab
 * marks a field on it that needs fixing.
 *
 * The form itself (validation, saving, drafts) lives in the contact-cards page; this
 * component only draws the fields from the react-hook-form `register` / `control` it is given.
 */

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import {
  Controller,
  type Control,
  type FieldErrors,
  type UseFormRegister,
  type UseFormRegisterReturn,
} from "react-hook-form";
import { Briefcase, Palette, Phone, UserRound, type LucideIcon } from "lucide-react";
import { AdminInput, AdminLabel, AdminTextarea } from "@/components/admin/ui";
import { UploadField } from "@/components/admin/UploadField";
import { AffiliationEditor } from "@/components/admin/AffiliationEditor";
import { PhoneListEditor, EmailListEditor, SocialListEditor } from "@/components/admin/ContactListEditor";
import { splitOfficeAddress, joinOfficeAddress, isMapsUrl } from "@/lib/office-address";
import { DEFAULT_SECTION_TITLES, SECTION_TITLE_MAX } from "@/lib/section-titles";
import type { ContactCardFormValues } from "@/lib/schemas/admin-crud";

export type CardTabId = "profile" | "work" | "contact" | "branding";

type FieldName = keyof ContactCardFormValues;

export const CARD_TABS: { id: CardTabId; label: string; icon: LucideIcon; fields: FieldName[] }[] = [
  { id: "profile", label: "Profile", icon: UserRound, fields: ["name", "role", "avatar", "bio"] },
  { id: "work", label: "Work", icon: Briefcase, fields: ["organization", "organizationUrl", "affiliationsRaw", "titleRoles"] },
  {
    id: "contact",
    label: "Contact",
    icon: Phone,
    fields: ["phonesRaw", "emailsRaw", "officeAddress", "websiteUrl", "socialLinksRaw", "titlePhone", "titleEmail", "titleOffice"],
  },
  {
    id: "branding",
    label: "Branding",
    icon: Palette,
    fields: [
      "cardLogoUrl",
      "qrCenterIconUrl",
      "cardBrandColor",
      "footerTextLine1",
      "footerTextLine2",
    ],
  },
];

/** Which tab a form field lives on (used to jump to the tab with the problem). */
export function tabForField(field: string): CardTabId | null {
  return CARD_TABS.find((t) => (t.fields as string[]).includes(field))?.id ?? null;
}

/** The first tab (left to right) that has a field with an error, if any. */
export function firstTabWithError(errors: FieldErrors<ContactCardFormValues>): CardTabId | null {
  return CARD_TABS.find((t) => t.fields.some((f) => errors[f]))?.id ?? null;
}

/** A titled block inside a tab: a small heading, then its fields. Blocks are separated by a thin line, not boxed. */
function Group({
  title,
  description,
  headingField,
  children,
}: {
  title: string;
  description?: string;
  /** Optional small input at the right of the title: the heading this block gets on the public card. */
  headingField?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-4 border-t border-[var(--admin-border-color,#E2E8F0)] pt-6 first:border-t-0 first:pt-0">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h4 className="text-[13px] font-semibold text-[var(--admin-text-color,#0F172A)]">{title}</h4>
          {description && <p className="mt-0.5 text-[12px] text-[var(--admin-muted-color,#64748B)]">{description}</p>}
        </div>
        {headingField}
      </header>
      {children}
    </section>
  );
}

/**
 * "Heading on the vCard": rename the title this block shows on the public card. Sits next to the
 * block it belongs to; the faded text is the default heading, and empty keeps it.
 */
function HeadingField({
  registration,
  placeholder,
  error,
}: {
  registration: UseFormRegisterReturn;
  placeholder: string;
  error?: string;
}) {
  return (
    <div className="w-full sm:w-auto">
      <label className="flex items-center gap-2 text-[12px] text-[var(--admin-muted-color,#64748B)]">
        <span className="whitespace-nowrap">Heading on the vCard</span>
        <input
          type="text"
          placeholder={placeholder}
          maxLength={SECTION_TITLE_MAX}
          aria-invalid={error ? true : undefined}
          className={`min-w-0 flex-1 rounded-md border bg-white px-2.5 py-1.5 text-[13px] text-[var(--admin-text-color,#0F172A)] placeholder-[var(--admin-muted-soft,#94A3B8)] focus:outline-none focus:ring-2 focus:ring-[var(--admin-primary,#003CBE)]/12 sm:w-48 sm:flex-none ${
            error ? "border-[var(--admin-danger,#EF4444)]" : "border-[var(--admin-border-color,#E2E8F0)]"
          }`}
          {...registration}
        />
      </label>
      {error && (
        <p role="alert" className="mt-1 text-[12px] font-medium text-[var(--admin-danger,#EF4444)]">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Address and Maps link share one form value. The link box keeps its own text
 * so a half-typed link never moves into the address; only a full http(s) link
 * is stored.
 */
function OfficeFields({
  value,
  onChange,
  onBlur,
  error,
}: {
  value: string | null | undefined;
  onChange: (next: string) => void;
  onBlur: () => void;
  error?: string;
}) {
  const { address, mapsUrl } = splitOfficeAddress(value);
  const [draft, setDraft] = useState<{ text: string; value: string } | null>(null);
  // Ignore the draft once the form value changes elsewhere (reset, other card).
  const link = draft && draft.value === (value ?? "") ? draft.text : mapsUrl;
  const incomplete = link.trim() !== "" && !isMapsUrl(link);

  const update = (nextAddress: string, nextLink: string) => {
    const next = joinOfficeAddress(nextAddress, isMapsUrl(nextLink) ? nextLink : "");
    setDraft({ text: nextLink, value: next });
    onChange(next);
  };

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <AdminTextarea
        label="Address"
        error={error}
        placeholder={"Jhamsikhel, Lalitpur\nKathmandu, Nepal"}
        rows={3}
        value={address}
        onChange={(e) => update(e.target.value, link)}
        onBlur={onBlur}
      />
      <AdminInput
        label="Google Maps link (optional)"
        placeholder="https://maps.app.goo.gl/…"
        hint="Google Maps → Share → Copy link. “Get Directions” opens it; empty = search by the address."
        error={incomplete ? "Paste the full link, starting with https://. It will not be saved like this." : undefined}
        value={link}
        onChange={(e) => update(address, e.target.value)}
        onBlur={onBlur}
      />
    </div>
  );
}

export function CardEditorTabs({
  register,
  control,
  errors,
  activeTab,
  onTabChange,
  banner,
}: {
  register: UseFormRegister<ContactCardFormValues>;
  control: Control<ContactCardFormValues>;
  errors: FieldErrors<ContactCardFormValues>;
  activeTab: CardTabId;
  onTabChange: (tab: CardTabId) => void;
  /** Optional notice shown at the top of the panels (e.g. "prefilled from your default"). */
  banner?: ReactNode;
}) {
  const buttons = useRef<Partial<Record<CardTabId, HTMLButtonElement | null>>>({});

  // ← → Home End move between tabs, like a native tab bar.
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (e.key === "ArrowRight") next = (index + 1) % CARD_TABS.length;
    else if (e.key === "ArrowLeft") next = (index - 1 + CARD_TABS.length) % CARD_TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = CARD_TABS.length - 1;
    else return;
    e.preventDefault();
    const id = CARD_TABS[next].id;
    onTabChange(id);
    buttons.current[id]?.focus();
  };

  const panel = (id: CardTabId) => ({
    role: "tabpanel" as const,
    id: `card-tab-panel-${id}`,
    "aria-labelledby": `card-tab-${id}`,
    hidden: activeTab !== id,
    className: "space-y-6",
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        role="tablist"
        aria-label="vCard sections"
        className="flex flex-shrink-0 gap-1 overflow-x-auto border-b border-[var(--admin-border-color,#E2E8F0)] bg-white px-2 [scrollbar-width:none] sm:px-5 [&::-webkit-scrollbar]:hidden"
      >
        {CARD_TABS.map((tab, index) => {
          const active = tab.id === activeTab;
          const hasError = tab.fields.some((f) => errors[f]);
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                buttons.current[tab.id] = el;
              }}
              type="button"
              role="tab"
              id={`card-tab-${tab.id}`}
              aria-selected={active}
              aria-controls={`card-tab-panel-${tab.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => onTabChange(tab.id)}
              onKeyDown={(e) => onKeyDown(e, index)}
              className={`relative -mb-px inline-flex flex-shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-[14px] font-medium transition-colors max-[420px]:px-2.5 ${
                active
                  ? "border-[var(--admin-primary,#003CBE)] text-[var(--admin-primary,#003CBE)]"
                  : "border-transparent text-[var(--admin-muted-color,#64748B)] hover:text-[var(--admin-text-color,#0F172A)]"
              }`}
            >
              {/* icons are dropped on very narrow screens so all four tabs fit without scrolling */}
              <Icon size={16} aria-hidden="true" className="max-[420px]:hidden" />
              {tab.label}
              {hasError && (
                <span
                  className="h-2 w-2 rounded-full bg-[var(--admin-danger,#EF4444)]"
                  role="img"
                  aria-label="This tab has a field that needs fixing"
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto bg-white px-4 py-5 sm:px-6 sm:py-6">
        {banner}

        {/* ── Profile ─────────────────────────────────────────────── */}
        <div {...panel("profile")}>
          <Group title="Who is this card for?">
            <div className="grid gap-4 md:grid-cols-2">
              <AdminInput
                label="Name *"
                error={errors.name?.message}
                placeholder="e.g. Brijesh Menon"
                hint="The card headline, short link and contact file name."
                autoFocus
                {...register("name")}
              />
              <AdminInput
                label="Role / job title"
                error={errors.role?.message}
                placeholder="e.g. Creative Director"
                {...register("role")}
              />
            </div>
            <Controller
              name="avatar"
              control={control}
              render={({ field }) => (
                <UploadField
                  label="Photo"
                  value={field.value}
                  onChange={field.onChange}
                  error={errors.avatar?.message}
                  hint="The round photo on the card, also saved in the contact."
                />
              )}
            />
          </Group>
          <Group title="About">
            <AdminTextarea
              label="Bio"
              error={errors.bio?.message}
              placeholder="A short introduction shown on the card…"
              rows={4}
              {...register("bio")}
            />
          </Group>
        </div>

        {/* ── Work ────────────────────────────────────────────────── */}
        <div {...panel("work")}>
          <Group title="Main organization">
            <div className="grid gap-4 md:grid-cols-2">
              <AdminInput
                label="Organization"
                error={errors.organization?.message}
                placeholder="V-Chitra Pvt. Ltd."
                hint="Shown next to the role under the name."
                {...register("organization")}
              />
              <AdminInput
                label="Website (optional)"
                error={errors.organizationUrl?.message}
                placeholder="https://v-chitra.com"
                hint="Makes the organization name a link."
                {...register("organizationUrl")}
              />
            </div>
          </Group>
          <Group
            title="More roles & organizations"
            description="Another role somewhere else? Add it with its own website."
            headingField={
              <HeadingField
                registration={register("titleRoles")}
                placeholder={DEFAULT_SECTION_TITLES.roles}
                error={errors.titleRoles?.message}
              />
            }
          >
            <Controller
              name="affiliationsRaw"
              control={control}
              render={({ field }) => (
                <AffiliationEditor value={field.value ?? ""} onChange={field.onChange} error={errors.affiliationsRaw?.message} />
              )}
            />
          </Group>
        </div>

        {/* ── Contact ─────────────────────────────────────────────── */}
        <div {...panel("contact")}>
          <Group
            title="Phone numbers"
            headingField={
              <HeadingField
                registration={register("titlePhone")}
                placeholder={DEFAULT_SECTION_TITLES.phone}
                error={errors.titlePhone?.message}
              />
            }
          >
            <Controller
              name="phonesRaw"
              control={control}
              render={({ field }) => (
                <PhoneListEditor value={field.value ?? ""} onChange={field.onChange} error={errors.phonesRaw?.message} />
              )}
            />
          </Group>
          <Group
            title="Email addresses"
            headingField={
              <HeadingField
                registration={register("titleEmail")}
                placeholder={DEFAULT_SECTION_TITLES.email}
                error={errors.titleEmail?.message}
              />
            }
          >
            <Controller
              name="emailsRaw"
              control={control}
              render={({ field }) => (
                <EmailListEditor value={field.value ?? ""} onChange={field.onChange} error={errors.emailsRaw?.message} />
              )}
            />
          </Group>
          <Group
            title="Office"
            description="The address and website are shown together in one block on the card."
            headingField={
              <HeadingField
                registration={register("titleOffice")}
                placeholder={DEFAULT_SECTION_TITLES.office}
                error={errors.titleOffice?.message}
              />
            }
          >
            <Controller
              name="officeAddress"
              control={control}
              render={({ field }) => (
                <OfficeFields
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={errors.officeAddress?.message}
                />
              )}
            />
          </Group>
          <Group title="Web & social">
            <AdminInput
              label="Personal website"
              error={errors.websiteUrl?.message}
              placeholder="https://v-chitra.com"
              {...register("websiteUrl")}
            />
            <div>
              <AdminLabel>Social links</AdminLabel>
              <Controller
                name="socialLinksRaw"
                control={control}
                render={({ field }) => (
                  <SocialListEditor value={field.value ?? ""} onChange={field.onChange} error={errors.socialLinksRaw?.message} />
                )}
              />
            </div>
          </Group>
        </div>

        {/* ── Branding ────────────────────────────────────────────── */}
        <div {...panel("branding")}>
          <Group title="Logo & QR icon" description="Leave a picture empty to use the global agency logo.">
            <Controller
              name="cardLogoUrl"
              control={control}
              render={({ field }) => (
                <UploadField
                  label="Logo"
                  value={field.value}
                  onChange={field.onChange}
                  error={errors.cardLogoUrl?.message}
                  hint="Top-left of the card."
                />
              )}
            />
            <Controller
              name="qrCenterIconUrl"
              control={control}
              render={({ field }) => (
                <UploadField
                  label="QR center icon (PNG or SVG)"
                  value={field.value}
                  onChange={field.onChange}
                  error={errors.qrCenterIconUrl?.message}
                  hint="Middle of the QR code. Colors and shape: click the card's QR picture."
                />
              )}
            />
          </Group>
          <Group title="Colors & footer">
            <Controller
              name="cardBrandColor"
              control={control}
              render={({ field }) => (
                <div>
                  <AdminLabel>Brand color</AdminLabel>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      aria-label="Pick the brand color"
                      value={field.value || "#c08ab4"}
                      onChange={(e) => field.onChange(e.target.value)}
                      className="h-10 w-12 flex-shrink-0 cursor-pointer rounded-lg border border-[var(--admin-border-color,#E2E8F0)]"
                    />
                    <input
                      type="text"
                      value={field.value}
                      onChange={(e) => field.onChange(e.target.value)}
                      onBlur={field.onBlur}
                      aria-label="Brand color (hex)"
                      aria-invalid={errors.cardBrandColor ? true : undefined}
                      placeholder="#c08ab4 (default)"
                      className={`w-full max-w-[220px] rounded-lg border bg-white px-3 py-2 font-mono text-[14px] ${
                        errors.cardBrandColor ? "border-[var(--admin-danger,#EF4444)]" : "border-[var(--admin-border-color,#E2E8F0)]"
                      }`}
                    />
                  </div>
                  <p className="mt-1.5 text-[12px] text-[var(--admin-muted-color,#64748B)]">
                    Buttons, icons, role text and section labels on the card.
                  </p>
                  {errors.cardBrandColor && (
                    <p role="alert" className="mt-1.5 text-[12px] font-medium text-[var(--admin-danger,#EF4444)]">
                      {errors.cardBrandColor.message}
                    </p>
                  )}
                </div>
              )}
            />
            <div className="grid gap-4 md:grid-cols-2">
              <AdminInput
                label="Footer line 1"
                error={errors.footerTextLine1?.message}
                placeholder="V-Chitra (defaults to site name)"
                {...register("footerTextLine1")}
              />
              <AdminInput
                label="Footer line 2"
                error={errors.footerTextLine2?.message}
                placeholder="Powered by V-Chitra"
                {...register("footerTextLine2")}
              />
            </div>
          </Group>
        </div>
      </div>
    </div>
  );
}
