"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Controller } from "react-hook-form";
import { CheckCircle2, KeyRound } from "lucide-react";
import { AdminButton, AdminCard } from "@/components/admin/ui";
import { PasswordInput } from "@/components/admin/PasswordInput";
import { PasswordStrengthMeter } from "@/components/admin/PasswordStrengthMeter";
import { useResettableForm } from "@/lib/hooks/use-resettable-form";
import { applyServerErrors, type ServerErrorPayload } from "@/lib/form-helpers";
import { changePasswordSchema, type ChangePasswordValues } from "@/lib/schemas/auth";

const CHANGE_PASSWORD_FIELDS = ["current", "next", "confirm"] as const;
type ChangePasswordField = (typeof CHANGE_PASSWORD_FIELDS)[number];

const CHANGE_PASSWORD_DEFAULTS: ChangePasswordValues = { current: "", next: "", confirm: "" };

/** The users API reports its errors under its own field names. */
const API_FIELD_TO_FORM: Record<string, ChangePasswordField> = {
  currentPassword: "current",
  password: "next",
  confirmPassword: "confirm",
};

/**
 * "Change password" card on the profile page.
 *
 * Posts to PUT /api/admin/users/:id with { password, currentPassword,
 * confirmPassword }. That endpoint revokes EVERY session of the account —
 * including the one doing the change — so a successful change always ends
 * on the login page instead of leaving the admin on a page whose next
 * request would fail with 401.
 */

/**
 * "Forgot your current password?" — for an admin who is signed in but does not
 * remember the current password the form above asks for. It asks the normal
 * forgot-password endpoint for a one-time reset link for THIS account's email.
 * With email (SMTP) set up the link is emailed; on a local development machine
 * the link is shown right here so no email is needed.
 */
function ForgotCurrentPassword({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ devResetUrl?: string; smtpConfigured: boolean; message: string } | null>(null);

  const send = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (data.ok) {
        setResult({
          devResetUrl: typeof data.devResetUrl === "string" ? data.devResetUrl : undefined,
          smtpConfigured: data.smtpConfigured !== false,
          message: typeof data.message === "string" ? data.message : "",
        });
      } else {
        setError(data.error || "Could not create a reset link. Please try again.");
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-xl mt-6 pt-5 border-t border-[var(--admin-border-color,#E2E8F0)]">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="text-[14px] font-medium text-[var(--admin-primary,#003CBE)] hover:underline"
        >
          Forgot your current password?
        </button>
      ) : (
        <div className="rounded-xl border border-[var(--admin-border-color,#E2E8F0)] bg-[var(--admin-border-soft,#F1F5F9)]/60 p-4 space-y-3">
          <p className="text-[15px] font-semibold text-[var(--admin-text-color,#0F172A)]">Forgot your current password?</p>
          <p className="text-[14px] text-[var(--admin-muted-color,#64748B)]">
            No problem. We will create a one-time reset link for <strong>{email}</strong>. Open it to choose a new
            password — you won&apos;t need the old one.
          </p>

          {result?.devResetUrl ? (
            <div className="space-y-2">
              <p className="text-[14px] text-emerald-800 bg-emerald-50 border border-emerald-200/70 rounded-lg px-3 py-2">
                Your reset link is ready. It works once and expires in 15 minutes.
              </p>
              <a
                href={result.devResetUrl}
                style={{ color: "#fff" }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--admin-primary,#003CBE)] text-[14px] font-semibold hover:opacity-90"
              >
                <KeyRound size={14} /> Open reset password page
              </a>
            </div>
          ) : result ? (
            <p className="text-[14px] text-[var(--admin-text-color,#0F172A)] bg-white border border-[var(--admin-border-color,#E2E8F0)] rounded-lg px-3 py-2">
              {result.smtpConfigured
                ? `A reset link was sent to ${email}. Check your inbox (and spam folder). It expires in 15 minutes.`
                : result.message}
            </p>
          ) : (
            <div className="flex items-center gap-3">
              <AdminButton onClick={() => void send()} loading={busy} disabled={busy}>
                {!busy && <KeyRound size={14} />} Get reset link
              </AdminButton>
              <AdminButton variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
                Cancel
              </AdminButton>
            </div>
          )}

          {error && (
            <p role="alert" className="text-[13px] font-medium text-[var(--admin-danger,#EF4444)]">
              {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function ChangePasswordCard({ userId, email }: { userId: string; email?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState("");
  const [done, setDone] = useState(false);
  const [nextFocused, setNextFocused] = useState(false);

  const {
    control,
    handleSubmit,
    setError,
    reset,
    watch,
    formState: { errors, isSubmitted },
  } = useResettableForm<ChangePasswordValues>({
    schema: changePasswordSchema,
    defaultValues: CHANGE_PASSWORD_DEFAULTS,
    onResetAuxiliary: () => setServerError(""),
  });

  const current = watch("current");
  const next = watch("next");

  const onValid = async (values: ChangePasswordValues) => {
    setServerError("");
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password: values.next,
          currentPassword: values.current,
          confirmPassword: values.confirm,
        }),
      });
      const data: ServerErrorPayload = await res.json();
      if (data.ok) {
        reset(CHANGE_PASSWORD_DEFAULTS);
        setDone(true);
        // Give the confirmation a moment to be read before the session ends.
        window.setTimeout(() => router.replace("/superadmin/login"), 2500);
        return;
      }
      const remapped: ServerErrorPayload = {
        ...data,
        field: data.field ? API_FIELD_TO_FORM[data.field] ?? data.field : undefined,
        errors: Array.isArray(data.errors)
          ? data.errors.map((item) => ({
              ...item,
              name: item.name ? API_FIELD_TO_FORM[item.name] ?? item.name : item.name,
            }))
          : data.errors,
      };
      const { summary } = applyServerErrors(
        remapped,
        setError,
        CHANGE_PASSWORD_FIELDS,
        "Failed to change password."
      );
      setServerError(summary);
    } catch {
      setServerError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminCard title="Change Password" className="mt-6">
      <form
        id="admin-change-password-form"
        noValidate
        // The rejected handler also runs when client-side validation stops the
        // request: a new attempt makes the previous server message obsolete,
        // so a stale "Current password is incorrect" must not stay on screen.
        onSubmit={handleSubmit(onValid, () => setServerError(""))}
        autoComplete="off"
        className="max-w-xl space-y-4"
      >
        {done ? (
          <div
            role="status"
            className="p-4 rounded-xl bg-emerald-50 border border-emerald-200/70 text-emerald-900 text-[15px] flex items-start gap-2"
          >
            <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" />
            <span>
              Password updated. For your security every session of this account was signed
              out — you are being taken back to the login page.
            </span>
          </div>
        ) : (
          <>
            <p className="text-[14px] text-[var(--admin-muted-color,#64748B)]">
              Choose a new password. You will be signed out on every device once it is saved.
            </p>

            <Controller
              name="current"
              control={control}
              render={({ field }) => (
                <PasswordInput
                  ref={field.ref}
                  id="change-password-current"
                  label="Current password *"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={errors.current?.message}
                  placeholder="Enter your current password"
                  revealable={false}
                  name="current-pw-xyz789"
                  autoComplete="new-password"
                />
              )}
            />

            <div>
              <Controller
                name="next"
                control={control}
                render={({ field }) => (
                  <PasswordInput
                    ref={field.ref}
                    id="change-password-next"
                    label="New password *"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={() => {
                      setNextFocused(false);
                      field.onBlur();
                    }}
                    error={errors.next?.message}
                    placeholder="Enter a new password"
                    name="new-pw-xyz789"
                    autoComplete="new-password"
                  />
                )}
              />
              {/* onFocus bubbles in React, so this also fires for the input above. */}
              <div onFocus={() => setNextFocused(true)}>
                <PasswordStrengthMeter
                  password={next}
                  expanded={nextFocused}
                  showErrors={isSubmitted}
                  sameAsCurrent={!!next && next === current}
                />
              </div>
            </div>

            <Controller
              name="confirm"
              control={control}
              render={({ field }) => (
                <PasswordInput
                  ref={field.ref}
                  id="change-password-confirm"
                  label="Confirm new password *"
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={errors.confirm?.message}
                  placeholder="Re-enter the new password"
                  name="confirm-pw-xyz789"
                  autoComplete="new-password"
                />
              )}
            />

            {(serverError || errors.root?.serverError?.message) && (
              <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200/60 text-red-700 text-[14px]">
                {serverError || errors.root?.serverError?.message}
              </div>
            )}

            <div className="flex items-center gap-3">
              <AdminButton type="submit" loading={busy} disabled={busy}>
                {!busy && <KeyRound size={14} />} Update password
              </AdminButton>
              <AdminButton
                variant="ghost"
                onClick={() => reset(CHANGE_PASSWORD_DEFAULTS)}
                disabled={busy}
              >
                Clear
              </AdminButton>
            </div>
          </>
        )}
      </form>
      {!done && email ? <ForgotCurrentPassword email={email} /> : null}
    </AdminCard>
  );
}
