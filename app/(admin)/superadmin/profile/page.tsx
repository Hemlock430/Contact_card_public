"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Controller } from "react-hook-form";
import { Save, User, Lock, AlertTriangle, ShieldAlert, Loader2 } from "lucide-react";
import { AdminPageHeader, AdminCard, AdminInput, AdminLabel, AdminButton, AdminLoading, AdminToast, AdminModal, AdminDirtySaveBar } from "@/components/admin/ui";
import { UploadField } from "@/components/admin/UploadField";
import { PasswordInput } from "@/components/admin/PasswordInput";
import { ChangePasswordCard } from "@/components/admin/ChangePasswordCard";
import { useResettableForm } from "@/lib/hooks/use-resettable-form";
import { useUnsavedChanges } from "@/lib/hooks/use-unsaved-changes";
import { applyServerErrors } from "@/lib/form-helpers";
import {
  lockoutSchema,
  profileSchema,
  type LockoutFormValues,
  type ProfileFormValues,
} from "@/lib/schemas/auth";

const PROFILE_FIELDS = ["name", "email", "profileImage"] as const;
const LOCKOUT_DEFAULTS: LockoutFormValues = { password: "", confirmText: "" };
const LOCKOUT_FIELDS = ["password", "confirmText"] as const;

function LockoutAccountModal({
  open,
  onClose,
  onLocked,
}: {
  open: boolean;
  onClose: () => void;
  onLocked: () => void;
}) {
  if (!open) return null;
  return <LockoutAccountModalInner onClose={onClose} onLocked={onLocked} />;
}

function LockoutAccountModalInner({
  onClose,
  onLocked,
}: {
  onClose: () => void;
  onLocked: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState("");

  const {
    register,
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useResettableForm<LockoutFormValues>({
    schema: lockoutSchema,
    defaultValues: LOCKOUT_DEFAULTS,
    onResetAuxiliary: () => setServerError(""),
  });

  const handleClose = () => {
    if (busy) return;
    reset(LOCKOUT_DEFAULTS);
    setServerError("");
    onClose();
  };

  const onValid = async (values: LockoutFormValues) => {
    setServerError("");
    setBusy(true);
    try {
      const res = await fetch("/api/admin/auth/lockout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: values.password }),
      });
      const data = await res.json();
      if (data.ok) {
        reset(LOCKOUT_DEFAULTS);
        onLocked();
      } else {
        const { firstField, summary } = applyServerErrors(
          data,
          setError,
          LOCKOUT_FIELDS,
          "Failed to lock account."
        );
        if (!firstField) setServerError(summary);
      }
    } catch {
      setServerError("Network error. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AdminModal
      open
      onClose={handleClose}
      title="Lock your account?"
      size="md"
      footer={
        <>
          <AdminButton variant="ghost" onClick={handleClose} disabled={busy}>
            Cancel
          </AdminButton>
          <AdminButton
            type="submit"
            form="lockout-account-form"
            variant="danger"
            loading={busy}
          >
            {busy ? (
              <>
                <Loader2 size={14} className="animate-spin" /> Locking…
              </>
            ) : (
              <>
                <Lock size={14} /> Lock account now
              </>
            )}
          </AdminButton>
        </>
      }
    >
      <form id="lockout-account-form" noValidate onSubmit={handleSubmit(onValid)} className="space-y-4">
        <p className="text-[14px] text-[var(--admin-muted-color,#64748B)]">
          This action takes effect immediately. You will be signed
          out and won&apos;t be able to log back in until you reset
          your password.
        </p>
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200/60 text-amber-900 text-[14px] space-y-1">
          <p className="font-semibold flex items-center gap-1.5">
            <AlertTriangle size={13} /> Before you continue:
          </p>
          <ul className="list-disc list-inside space-y-0.5 ml-1">
            <li>All your sessions (including this one) will be revoked.</li>
            <li>Your account will be marked inactive.</li>
            <li>Any future login attempt with your current password will be rejected.</li>
            <li>To regain access, use the forgot-password flow — a reset link will be emailed to your registered admin email address.</li>
          </ul>
        </div>

        <Controller
          name="password"
          control={control}
          render={({ field }) => (
            <PasswordInput
              ref={field.ref}
              id="lockout-password"
              label="Your current password"
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              error={errors.password?.message}
              placeholder="Enter your password to confirm"
              revealable={false}
              name="lockout-pw-xyz789"
              autoComplete="new-password"
            />
          )}
        />

        <div>
          <label
            htmlFor="lockout-confirm"
            className="block text-[14px] font-medium text-[var(--admin-text-color,#0F172A)] mb-1.5"
          >
            Type <span className="font-mono font-bold text-red-600">LOCK MY ACCOUNT</span> to confirm
          </label>
          <input
            id="lockout-confirm"
            type="text"
            aria-invalid={Boolean(errors.confirmText)}
            placeholder="LOCK MY ACCOUNT"
            className={`w-full px-3.5 py-[9px] rounded-xl border bg-white text-[14px] font-mono text-[var(--admin-text-color,#0F172A)] placeholder-[var(--admin-muted-color,#64748B)] focus:outline-none focus:ring-2 ${
              errors.confirmText
                ? "border-[var(--admin-danger,#EF4444)] bg-red-50/30 focus:border-[var(--admin-danger,#EF4444)] focus:ring-[var(--admin-danger,#EF4444)]/10"
                : "border-[var(--admin-border-color,#E2E8F0)] focus:border-red-500/30 focus:ring-red-500/10"
            }`}
            autoComplete="off"
            {...register("confirmText")}
          />
          {errors.confirmText && (
            <p role="alert" className="text-[12px] font-medium text-[var(--admin-danger,#EF4444)] mt-1">
              {errors.confirmText.message}
            </p>
          )}
        </div>

        {(serverError || errors.root?.serverError?.message) && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200/60 text-red-700 text-[14px]">
            {serverError || errors.root?.serverError?.message}
          </div>
        )}
      </form>
    </AdminModal>
  );
}

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<{
    id: string;
    name?: string;
    email?: string;
    profileImage?: string;
    role?: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);
  const [showLockout, setShowLockout] = useState(false);

  const savedDefaults = useMemo<ProfileFormValues>(
    () => ({
      name: user?.name || "",
      email: user?.email || "",
      profileImage: user?.profileImage || "",
    }),
    [user]
  );

  const {
    register,
    control,
    watch,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isDirty },
  } = useResettableForm<ProfileFormValues>({
    schema: profileSchema,
    defaultValues: savedDefaults,
    resetKey: user ? `${user.id}:${savedDefaults.name}:${savedDefaults.email}:${savedDefaults.profileImage}` : "loading",
  });

  useUnsavedChanges(isDirty);

  const profileImageVal = watch("profileImage");

  useEffect(() => {
    fetch("/api/admin/auth/me")
      .then(async (r) => {
        const t = await r.text();
        return t && t.trim() ? JSON.parse(t) : { ok: false };
      })
      .then((data) => {
        if (data.ok) {
          setUser(data.user);
        }
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, []);

  const onValid = async (values: ProfileFormValues) => {
    if (!user) return;
    setSaving(true);
    try {
      const body = {
        name: values.name.trim(),
        email: values.email.trim(),
        profileImage: values.profileImage.trim(),
      };
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (data.ok) {
        const updatedUser = data.user || { ...user, ...body };
        setUser(updatedUser);
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("vchitra:admin-user-updated", { detail: updatedUser })
          );
        }
        setToast({ msg: "Profile updated", type: "success" });
      } else {
        const { summary } = applyServerErrors(data, setError, PROFILE_FIELDS, "Failed");
        setToast({ msg: summary, type: "error" });
      }
    } catch {
      setToast({ msg: "Network error", type: "error" });
    }
    setSaving(false);
  };

  if (loading) return <AdminLoading variant="form" count={2} />;

  return (
    <>
      <AdminPageHeader
        title="My Profile"
        description="Update your account information"
        action={
          <AdminButton type="submit" form="admin-profile-form" loading={saving}>
            <Save size={14} /> Save
          </AdminButton>
        }
      />

      <form id="admin-profile-form" noValidate onSubmit={handleSubmit(onValid)}>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Profile Image Card */}
          <AdminCard title="Profile Image">
            <div className="flex flex-col sm:flex-row sm:items-start gap-4">
              <div className="flex-shrink-0">
                {profileImageVal ? (
                  <img
                    src={profileImageVal}
                    alt="Profile"
                    className="w-20 h-20 rounded-full object-cover border-2 border-[var(--admin-border-color,#E2E8F0)]"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-full bg-[var(--admin-primary,#003CBE)]/[0.08] flex items-center justify-center border-2 border-[var(--admin-border-color,#E2E8F0)]">
                    <User size={32} className="text-[var(--admin-primary,#003CBE)]" />
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <Controller
                  name="profileImage"
                  control={control}
                  render={({ field }) => (
                    <UploadField
                      label="Profile Photo"
                      showPreview={false}
                      value={field.value}
                      onChange={(url) => field.onChange(url)}
                      error={errors.profileImage?.message}
                    />
                  )}
                />
              </div>
            </div>
          </AdminCard>

          {/* Account Information Card */}
          <AdminCard title="Account Information">
            <div className="space-y-4">
              <AdminInput
                label="Name *"
                error={errors.name?.message}
                {...register("name")}
              />
              <AdminInput
                label="Email *"
                type="email"
                error={errors.email?.message}
                {...register("email")}
              />
              <div>
                <AdminLabel>Role</AdminLabel>
                <p className="text-[15px] text-[var(--admin-muted-color,#64748B)]">{user?.role}</p>
              </div>
            </div>
          </AdminCard>
        </div>
      </form>

      {/* ── Change password (self-service; signs out every device) ── */}
      {user && <ChangePasswordCard userId={user.id} email={user.email} />}

      {/* ── Danger Zone: Account Lockout ─────────────────────────── */}
      <AdminCard title="Danger Zone" className="mt-6">
        <div className="flex flex-col sm:flex-row sm:items-start gap-4 p-4 rounded-xl bg-red-50/60 border border-red-200/60">
          <div className="flex-shrink-0 w-11 h-11 rounded-xl bg-red-100 flex items-center justify-center">
            <ShieldAlert size={22} className="text-red-600" />
          </div>
          <div className="flex-1">
            <p className="text-[15px] font-semibold text-[var(--admin-text-color,#0F172A)] mb-1">
              Lock account
            </p>
            <p className="text-[14px] text-[var(--admin-muted-color,#64748B)] mb-3">
              Immediately disables your account and signs you out on every
              device. No one — not even you — will be able to log in with
              your current password. Use this if you suspect your account
              has been compromised, or you need to walk away from the
              dashboard for a while. To regain access, you&apos;ll need to
              use the <strong>forgot-password</strong> flow from the login
              page (a reset link will be emailed to your registered admin
              email address).
            </p>
            <AdminButton
              variant="danger"
              onClick={() => setShowLockout(true)}
            >
              <Lock size={14} /> Lock account
            </AdminButton>
          </div>
        </div>
      </AdminCard>

      <LockoutAccountModal
        open={showLockout}
        onClose={() => setShowLockout(false)}
        onLocked={() => {
          setShowLockout(false);
          setToast({
            msg: "Account locked. Redirecting to login…",
            type: "success",
          });
          setTimeout(() => {
            router.push("/superadmin/login");
          }, 1200);
        }}
      />

      <AdminDirtySaveBar
        dirty={isDirty}
        saving={saving}
        formId="admin-profile-form"
        onReset={() => reset(savedDefaults)}
        saveLabel="Save Profile"
      />
      {toast && <AdminToast message={toast.msg} type={toast.type} onClose={() => setToast(null)} />}
    </>
  );
}
