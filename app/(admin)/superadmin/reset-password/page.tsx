"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Eye, EyeOff, Shield, Loader2, CheckCircle2, AlertTriangle, Lock,
} from "lucide-react";
import { useResettableForm } from "@/lib/hooks/use-resettable-form";
import { applyServerErrors } from "@/lib/form-helpers";
import { resetPasswordSchema, type ResetPasswordValues } from "@/lib/schemas/auth";

type Status = "checking" | "valid" | "invalid";

const RESET_DEFAULTS: ResetPasswordValues = { password: "", confirmPassword: "" };
const RESET_FIELDS = ["password", "confirmPassword"] as const;

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [status, setStatus] = useState<Status>(() => (token ? "checking" : "invalid"));
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState("");
  const [done, setDone] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors },
  } = useResettableForm<ResetPasswordValues>({
    schema: resetPasswordSchema,
    defaultValues: RESET_DEFAULTS,
    resetKey: token,
    onResetAuxiliary: () => {
      setShowPassword(false);
      setServerError("");
    },
  });

  const passwordVal = watch("password") || "";

  useEffect(() => {
    if (!token) return;
    fetch(`/api/admin/auth/reset-password?token=${encodeURIComponent(token)}`)
      .then(async (r) => { const t = await r.text(); return t && t.trim() ? JSON.parse(t) : { ok: false }; })
      .then((data) => {
        setStatus(data.valid ? "valid" : "invalid");
      })
      .catch(() => setStatus("invalid"));
  }, [token]);

  const onValid = async (values: ResetPasswordValues) => {
    setServerError("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password: values.password }),
      });
      const data = await res.json();
      if (!data.ok) {
        const { firstField, summary } = applyServerErrors(
          data,
          setError,
          RESET_FIELDS,
          "Reset failed."
        );
        if (!firstField) setServerError(summary);
        setLoading(false);
        return;
      }
      setDone(true);
      // Redirect to login after 3 seconds.
      setTimeout(() => router.push("/superadmin/login"), 3000);
    } catch {
      setServerError("Network error. Please try again.");
      setLoading(false);
    }
  };

  // Password strength (visual feedback only — policy is enforced server-side)
  const strength = (() => {
    let s = 0;
    if (passwordVal.length >= 8) s++;
    if (passwordVal.length >= 12) s++;
    if (/[A-Z]/.test(passwordVal)) s++;
    if (/[0-9]/.test(passwordVal)) s++;
    if (/[^A-Za-z0-9]/.test(passwordVal)) s++;
    return s; // 0-5
  })();
  const strengthLabel = ["Very weak", "Weak", "OK", "Good", "Strong", "Very strong"][strength];
  const strengthColor = ["#EF4444", "#F59E0B", "#EAB308", "#84CC16", "#22C55E", "#16A34A"][strength];

  // ── Success screen ────────────────────────────────────────
  if (done) {
    return (
      <div className="text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-xl bg-green-500 mb-4 shadow-lg shadow-green-500/20">
          <CheckCircle2 size={32} className="text-white" />
        </div>
        <h1
          className="text-3xl w-full max-w-none text-center font-bold text-[var(--admin-text-color,#0F172A)] mb-2"
          style={{ fontFamily: "Roboto, system-ui, sans-serif" }}
        >
          PASSWORD RESET
        </h1>
        <p className="text-[var(--admin-muted-color,#64748B)] text-[15px] mb-6">
          Your password has been changed successfully. All your other sessions
          have been signed out.
        </p>
        <p className="text-[14px] text-[var(--admin-muted-color,#64748B)]">
          Redirecting to login...
        </p>
        <div className="mt-4">
          <Loader2 size={20} className="animate-spin text-[var(--admin-primary,#003CBE)] mx-auto" />
        </div>
      </div>
    );
  }

  const effectiveStatus: Status = token ? status : "invalid";

  // ── Checking token ────────────────────────────────────────
  if (effectiveStatus === "checking") {
    return (
      <div className="text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-xl bg-[var(--admin-primary,#003CBE)] mb-4 shadow-lg shadow-[var(--admin-primary,#003CBE)]/20">
          <Loader2 size={32} className="text-white animate-spin" />
        </div>
        <h1
          className="text-3xl w-full max-w-none text-center font-bold text-[var(--admin-text-color,#0F172A)]"
          style={{ fontFamily: "Roboto, system-ui, sans-serif" }}
        >
          VERIFYING LINK
        </h1>
        <p className="text-[var(--admin-muted-color,#64748B)] text-[15px] mt-2">
          Checking your reset link...
        </p>
      </div>
    );
  }

  // ── Invalid / expired link ────────────────────────────────
  if (effectiveStatus === "invalid") {
    return (
      <div className="text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-xl bg-red-500 mb-4 shadow-lg shadow-red-500/20">
          <AlertTriangle size={32} className="text-white" />
        </div>
        <h1
          className="text-3xl w-full max-w-none text-center font-bold text-[var(--admin-text-color,#0F172A)]"
          style={{ fontFamily: "Roboto, system-ui, sans-serif" }}
        >
          LINK INVALID
        </h1>
        <p className="text-[var(--admin-muted-color,#64748B)] text-[15px] mt-2 mb-6">
          This reset link is invalid, expired, or has already been used.
          Reset links are valid for 15 minutes.
        </p>
        <Link
          href="/superadmin/forgot-password"
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[var(--admin-primary,#003CBE)] text-[var(--admin-button-text,#FFFFFF)] font-bold text-[15px] hover:bg-[var(--admin-primary-hover,#002D96)] transition-colors"
        >
          Request a new link
        </Link>
      </div>
    );
  }

  // ── Valid — show the new password form ────────────────────
  return (
    <>
      <div className="text-center mb-10">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-xl bg-[var(--admin-primary,#003CBE)] mb-4 shadow-lg shadow-[var(--admin-primary,#003CBE)]/20">
          <Lock size={32} className="text-white" />
        </div>
        <h1
          className="text-3xl w-full max-w-none text-center font-bold text-[var(--admin-text-color,#0F172A)]"
          style={{ fontFamily: "Roboto, system-ui, sans-serif" }}
        >
          NEW PASSWORD
        </h1>
        <p className="text-[var(--admin-muted-color,#64748B)] text-[15px] mt-2">
          Set a new password for your admin account
        </p>
      </div>

      <form noValidate onSubmit={handleSubmit(onValid)} className="space-y-5">
        <div>
          <label
            htmlFor="password"
            className="block text-[15px] font-medium text-[var(--admin-text-color,#0F172A)] mb-1.5"
          >
            New password
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              aria-invalid={Boolean(errors.password)}
              className={`w-full px-4 py-3 rounded-xl bg-white border ${
                errors.password
                  ? "border-[var(--admin-danger,#EF4444)] bg-red-50/30 focus:border-[var(--admin-danger,#EF4444)] focus:ring-2 focus:ring-[var(--admin-danger,#EF4444)]/10"
                  : "border-[var(--admin-border-color,#E2E8F0)] focus:border-[var(--admin-primary,#003CBE)]/30 focus:ring-2 focus:ring-[var(--admin-primary,#003CBE)]/8"
              } text-[var(--admin-text-color,#0F172A)] placeholder-[var(--admin-muted-color,#64748B)] focus:outline-none transition-colors text-[15px] pr-10`}
              placeholder="••••••••"
              autoFocus
              {...register("password")}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--admin-muted-color,#64748B)] hover:text-[var(--admin-text-color,#0F172A)]"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {errors.password && (
            <p role="alert" className="text-[12px] font-medium text-[var(--admin-danger,#EF4444)] mt-1.5">
              {errors.password.message}
            </p>
          )}
          {passwordVal && (
            <div className="mt-2 flex items-center gap-2">
              <div className="flex-1 h-1.5 rounded-full bg-gray-200 overflow-hidden">
                <div
                  className="h-full transition-all"
                  style={{
                    width: `${(strength / 5) * 100}%`,
                    backgroundColor: strengthColor,
                  }}
                />
              </div>
              <span
                className="text-[14px] font-medium"
                style={{ color: strengthColor }}
              >
                {strengthLabel}
              </span>
            </div>
          )}
        </div>

        <div>
          <label
            htmlFor="confirmPassword"
            className="block text-[15px] font-medium text-[var(--admin-text-color,#0F172A)] mb-1.5"
          >
            Confirm password
          </label>
          <input
            id="confirmPassword"
            type={showPassword ? "text" : "password"}
            aria-invalid={Boolean(errors.confirmPassword)}
            className={`w-full px-4 py-3 rounded-xl bg-white border ${
              errors.confirmPassword
                ? "border-[var(--admin-danger,#EF4444)] bg-red-50/30 focus:border-[var(--admin-danger,#EF4444)] focus:ring-2 focus:ring-[var(--admin-danger,#EF4444)]/10"
                : "border-[var(--admin-border-color,#E2E8F0)] focus:border-[var(--admin-primary,#003CBE)]/30 focus:ring-2 focus:ring-[var(--admin-primary,#003CBE)]/8"
            } text-[var(--admin-text-color,#0F172A)] placeholder-[var(--admin-muted-color,#64748B)] focus:outline-none transition-colors text-[15px]`}
            placeholder="••••••••"
            {...register("confirmPassword")}
          />
          {errors.confirmPassword && (
            <p role="alert" className="text-[12px] font-medium text-[var(--admin-danger,#EF4444)] mt-1.5">
              {errors.confirmPassword.message}
            </p>
          )}
        </div>

        {(serverError || errors.root?.serverError?.message) && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200/60 text-[var(--admin-danger,#EF4444)] text-[15px]">
            {serverError || errors.root?.serverError?.message}
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[var(--admin-primary,#003CBE)] text-[var(--admin-button-text,#FFFFFF)] font-bold text-base hover:bg-[var(--admin-primary-hover,#002D96)] hover:shadow-lg hover:shadow-[var(--admin-primary,#003CBE)]/25 transition-all duration-300 disabled:opacity-50"
        >
          {loading ? (
            <span className="flex items-center gap-2">
              <Loader2 size={18} className="animate-spin" />
              Resetting...
            </span>
          ) : (
            <span className="flex items-center gap-2">
              <Shield size={18} />
              Reset password
            </span>
          )}
        </button>
      </form>
    </>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="vchitra-admin min-h-screen bg-[#F1F5F9] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-gradient-to-br from-[#F1F5F9] via-white to-[#F1F5F9]" />
      <div className="absolute top-1/4 left-1/4 w-1/2 h-1/2 bg-[var(--admin-primary,#003CBE)]/5 blur-[120px] rounded-full" />

      <div className="relative z-10 w-full max-w-md">
        <Suspense
          fallback={
            <div className="text-center">
              <Loader2 className="animate-spin text-[var(--admin-primary,#003CBE)] mx-auto" />
            </div>
          }
        >
          <ResetPasswordForm />
        </Suspense>

        <div className="text-center mt-8">
          <Link
            href="/superadmin/login"
            className="text-[15px] text-[var(--admin-muted-color,#64748B)] hover:text-[var(--admin-primary,#003CBE)] transition-colors"
          >
            &larr; Back to login
          </Link>
        </div>
      </div>
    </div>
  );
}
