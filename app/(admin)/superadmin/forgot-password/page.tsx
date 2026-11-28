"use client";

import { useState } from "react";
import Link from "next/link";
import { Controller } from "react-hook-form";
import { Mail, ArrowLeft, CheckCircle2, Loader2, Shield, AlertTriangle } from "lucide-react";
import { useResettableForm } from "@/lib/hooks/use-resettable-form";
import { applyServerErrors } from "@/lib/form-helpers";
import { forgotPasswordSchema, type ForgotPasswordValues } from "@/lib/schemas/auth";

const FORGOT_DEFAULTS: ForgotPasswordValues = { email: "" };
const FORGOT_FIELDS = ["email"] as const;

export default function ForgotPasswordPage() {
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState("");
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  // "smtp" = the server has no SMTP setup (the notice explains the CLI reset).
  const [noSmtp, setNoSmtp] = useState(false);
  const [devResetUrl, setDevResetUrl] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useResettableForm<ForgotPasswordValues>({
    schema: forgotPasswordSchema,
    defaultValues: FORGOT_DEFAULTS,
    onResetAuxiliary: () => {
      setSubmitted(false);
      setServerError("");
      setResetNotice(null);
      setNoSmtp(false);
    },
  });

  const onValid = async (values: ForgotPasswordValues) => {
    setLoading(true);
    setServerError("");
    setResetNotice(null);
    try {
      const res = await fetch("/api/admin/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: values.email.trim() }),
      });
      const data = await res.json();
      if (data.ok) {
        // The API answers every well-formed address the same way, so this
        // message depends on the server setup only (SMTP configured or not),
        // never on whether the address belongs to an admin account.
        setResetNotice(data.message || null);
        setNoSmtp(data.smtpConfigured === false);
        setDevResetUrl(typeof data.devResetUrl === "string" ? data.devResetUrl : null);
        setSubmitted(true);
      } else {
        const { firstField, summary } = applyServerErrors(
          data,
          setError,
          FORGOT_FIELDS,
          "Failed to send reset email. Please try again."
        );
        if (!firstField) setServerError(summary);
      }
    } catch {
      setServerError("Network error. Please try again.");
    }
    setLoading(false);
  };

  return (
    <div className="vchitra-admin min-h-screen bg-[#F1F5F9] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-gradient-to-br from-[#F1F5F9] via-white to-[#F1F5F9]" />
      <div className="absolute top-1/4 left-1/4 w-1/2 h-1/2 bg-[var(--admin-primary,#003CBE)]/5 blur-[120px] rounded-full" />

      <div className="relative z-10 w-full max-w-md">
        <div className="text-center mb-10">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-xl bg-[var(--admin-primary,#003CBE)] mb-4">
            {submitted ? (
              <CheckCircle2 size={32} className="text-white" />
            ) : (
              <Mail size={32} className="text-white" />
            )}
          </div>
          <h1
            className="text-3xl w-full max-w-none block text-center font-bold text-[var(--admin-text-color,#0F172A)]"
            style={{ fontFamily: "Roboto, system-ui, sans-serif" }}
          >
            {submitted ? "CHECK YOUR EMAIL" : "RESET PASSWORD"}
          </h1>
          <p className="text-[var(--admin-muted-color,#64748B)] text-[15px] mt-2">
            {submitted
              ? "If the email exists, a reset link is on its way"
              : "We'll email you a link to set a new password"}
          </p>
        </div>

        {!submitted ? (
          <form noValidate onSubmit={handleSubmit(onValid)} className="space-y-5" autoComplete="off">
            <div>
              <label
                htmlFor="forgot-email"
                className="block text-[15px] font-medium text-[var(--admin-text-color,#0F172A)] mb-1.5"
              >
                Admin email
              </label>
              <Controller
                name="email"
                control={control}
                render={({ field }) => (
                  <input
                    ref={field.ref}
                    id="forgot-email"
                    type="email"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    aria-invalid={Boolean(errors.email)}
                    className={`w-full px-4 py-3 rounded-xl bg-white border ${errors.email
                      ? "border-[var(--admin-danger,#EF4444)] bg-red-50/30 focus:border-[var(--admin-danger,#EF4444)] focus:ring-2 focus:ring-[var(--admin-danger,#EF4444)]/10"
                      : "border-[var(--admin-border-color,#E2E8F0)] focus:border-[var(--admin-primary,#003CBE)]/30 focus:ring-2 focus:ring-[var(--admin-primary,#003CBE)]/8"
                      } text-[var(--admin-text-color,#0F172A)] placeholder-[var(--admin-muted-color,#64748B)] focus:outline-none transition-colors text-[15px]`}
                    placeholder="Enter your admin email"
                    autoFocus
                    name="forgot-reset-email-xyz789"
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    data-form-type="other"
                  />
                )}
              />
              {errors.email && (
                <p role="alert" className="text-[12px] font-medium text-[var(--admin-danger,#EF4444)] mt-1.5">
                  {errors.email.message}
                </p>
              )}
              <p className="text-[14px] text-[var(--admin-muted-color,#64748B)] mt-2">
                Only the registered admin email address can be reset from here.
              </p>
            </div>

            {(serverError || errors.root?.serverError?.message) && (
              <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200/60 text-[var(--admin-danger,#EF4444)] text-[15px]">
                {serverError || errors.root?.serverError?.message}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[var(--admin-primary,#003CBE)] text-[var(--admin-button-text,#FFFFFF)] font-bold text-base hover:bg-[var(--admin-primary-hover,#002D96)] transition-all duration-300 disabled:opacity-50"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <Loader2 size={18} className="animate-spin" />
                  Sending...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <Mail size={18} />
                  Send reset link
                </span>
              )}
            </button>
          </form>
        ) : (
          <div className="space-y-5">
            {noSmtp ? (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-[15px] space-y-2">
                <p className="font-semibold flex items-center gap-2">
                  <AlertTriangle size={16} /> SMTP not configured
                </p>
                <p className="text-[14px]">{resetNotice}</p>
                {devResetUrl && (
                  <div className="pt-2">
                    <p className="text-[14px] mb-2">
                      You are running on your own computer, so you can reset the password right now:
                    </p>
                    <a
                      href={devResetUrl}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--admin-primary,#003CBE)] text-white font-semibold text-[14px] hover:opacity-90"
                    >
                      Open reset password page
                    </a>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-green-50 border border-green-200/60 text-green-800 text-[15px]">
                <p className="font-semibold mb-1">Reset link sent.</p>
                <p className="text-[14px]">
                  Check your inbox (and spam folder) for an email from
                  <strong> V-Chitra Admin</strong>. The link is valid for 15 minutes.
                </p>
              </div>
            )}
            <div className="p-4 rounded-xl bg-blue-50 border border-blue-200/60 text-blue-800 text-[14px] space-y-1">
              <p className="font-semibold flex items-center gap-1.5">
                <Shield size={14} /> Didn&apos;t get it?
              </p>
              <ul className="list-disc list-inside space-y-1 ml-1">
                <li>Wait 1-2 minutes for the email to arrive</li>
                <li>Check your spam / junk folder</li>
                <li>Make sure SMTP is configured on the server (.env)</li>
                <li>Or reset directly on the server: <code>npm run reset-password</code></li>
                <li>Try again with the same email — rate limit is 3 per 5 min</li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => {
                setSubmitted(false);
                reset(FORGOT_DEFAULTS);
                setServerError("");
                setResetNotice(null);
                setNoSmtp(false);
              }}
              className="w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white border border-[var(--admin-border-color,#E2E8F0)] text-[var(--admin-text-color,#0F172A)] font-semibold text-[15px] hover:bg-[var(--admin-border-soft,#F1F5F9)] transition-colors"
            >
              Try a different email
            </button>
          </div>
        )}

        <div className="text-center mt-8">
          <Link
            href="/superadmin/login"
            className="inline-flex items-center gap-1 text-[15px] text-[var(--admin-muted-color,#64748B)] hover:text-[var(--admin-primary,#003CBE)] transition-colors"
          >
            <ArrowLeft size={14} /> Back to login
          </Link>
        </div>
      </div>
    </div>
  );
}
