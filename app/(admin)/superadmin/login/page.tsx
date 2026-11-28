"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Controller } from "react-hook-form";
import {
  Eye,
  EyeOff,
  Shield,
  Zap,
  ArrowLeft,
  Loader2,
  Clock,
  QrCode,
  RefreshCw,
  Smartphone,
  ArrowUpRight,
} from "lucide-react";
import Topography from "@/components/public/Topography";
import { useResettableForm } from "@/lib/hooks/use-resettable-form";
import { applyServerErrors } from "@/lib/form-helpers";
import {
  loginSchema,
  twoFactorCodeSchema,
  type LoginFormValues,
  type TwoFactorCodeValues,
} from "@/lib/schemas/auth";

type Stage = "credentials" | "2fa";

const LOGIN_DEFAULTS: LoginFormValues = { email: "", password: "" };
const TWO_FA_DEFAULTS: TwoFactorCodeValues = { token: "" };
const LOGIN_FIELDS = ["email", "password"] as const;
const TWO_FA_FIELDS = ["token"] as const;

function LoginCredentialsForm({
  retryAfter,
  isLocked,
  onRateLimit,
  on2faRequired,
  onSuccess,
}: {
  retryAfter: number;
  isLocked: boolean;
  onRateLimit: (secs: number, msg: string) => void;
  on2faRequired: (tempToken: string) => void;
  onSuccess: () => void;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [rateError, setRateError] = useState("");

  const {
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useResettableForm<LoginFormValues>({
    schema: loginSchema,
    defaultValues: LOGIN_DEFAULTS,
    onResetAuxiliary: () => {
      setShowPassword(false);
      setRateError("");
    },
  });

  const onValid = async (values: LoginFormValues) => {
    if (isLocked || loading) return;

    setLoading(true);
    setRateError("");
    try {
      const res = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: values.email.trim(), password: values.password }),
      });
      const data = await res.json();

      if (res.status === 429 && typeof data.retryAfter === "number") {
        const secs = Math.max(1, Math.ceil(data.retryAfter));
        const msg = `Too many attempts. Try again in ${secs}s${
          data.retryAfter >= 60 ? " (or wait 1 minute)" : ""
        }.`;
        setRateError(msg);
        onRateLimit(secs, msg);
        setLoading(false);
        return;
      }

      if (!data.ok) {
        applyServerErrors(data, setError, LOGIN_FIELDS, "Login failed");
        setLoading(false);
        return;
      }

      onRateLimit(0, "");

      if (data.status === "2fa_required" && data.tempToken) {
        on2faRequired(data.tempToken);
        setLoading(false);
        return;
      }

      onSuccess();
    } catch {
      setError("root.serverError", { type: "server", message: "Network error" });
      setLoading(false);
    }
  };

  const serverMessage = rateError || errors.root?.serverError?.message || "";

  return (
    <form noValidate onSubmit={handleSubmit(onValid)} className="space-y-5" autoComplete="off">
      {/* Honeypot hidden inputs */}
      <input
        type="text"
        name="fake-username-hp"
        tabIndex={-1}
        autoComplete="username"
        className="absolute opacity-0 pointer-events-none -left-[9999px] w-px h-px"
        aria-hidden="true"
      />
      <input
        type="password"
        name="fake-password-hp"
        tabIndex={-1}
        autoComplete="current-password"
        className="absolute opacity-0 pointer-events-none -left-[9999px] w-px h-px"
        aria-hidden="true"
      />

      {/* Email field */}
      <div>
        <label
          htmlFor="email"
          className="block text-sm font-medium text-[var(--admin-text-color,#0F172A)] mb-1.5"
        >
          Email address
        </label>
        <Controller
          name="email"
          control={control}
          render={({ field }) => (
            <input
              ref={field.ref}
              id="email"
              type="email"
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              aria-invalid={Boolean(errors.email)}
              className={`w-full px-3.5 py-3 !min-h-0 !h-auto rounded-lg bg-white border ${
                errors.email
                  ? "border-[var(--admin-danger,#EF4444)] bg-red-50/30 focus:border-[var(--admin-danger,#EF4444)] focus:ring-2 focus:ring-[var(--admin-danger,#EF4444)]/10"
                  : "border-[var(--admin-border-color,#E2E8F0)] focus:border-[var(--admin-primary,#003CBE)] focus:ring-2 focus:ring-[var(--admin-primary,#003CBE)]/10"
              } text-[var(--admin-text-color,#0F172A)] placeholder-[var(--admin-muted-color,#64748B)] focus:outline-none transition-colors text-sm`}
              placeholder="you@example.com"
              autoFocus
              name="login-email-xyz789"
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
      </div>

      {/* Password field */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label
            htmlFor="password"
            className="block text-sm font-medium text-[var(--admin-text-color,#0F172A)]"
          >
            Password
          </label>
          <Link
            href="/superadmin/forgot-password"
            className="text-[13px] text-[var(--admin-muted-color,#64748B)] hover:text-[var(--admin-primary,#003CBE)] transition-colors"
          >
            Forgot password?
          </Link>
        </div>
        <div className="relative">
          <Controller
            name="password"
            control={control}
            render={({ field }) => (
              <input
                ref={field.ref}
                id="password"
                type={showPassword ? "text" : "password"}
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                aria-invalid={Boolean(errors.password)}
                className={`w-full px-3.5 py-3 !min-h-0 !h-auto rounded-lg bg-white border ${
                  errors.password
                    ? "border-[var(--admin-danger,#EF4444)] bg-red-50/30 focus:border-[var(--admin-danger,#EF4444)] focus:ring-2 focus:ring-[var(--admin-danger,#EF4444)]/10"
                    : "border-[var(--admin-border-color,#E2E8F0)] focus:border-[var(--admin-primary,#003CBE)] focus:ring-2 focus:ring-[var(--admin-primary,#003CBE)]/10"
                } text-[var(--admin-text-color,#0F172A)] placeholder-[var(--admin-muted-color,#64748B)] focus:outline-none transition-colors text-sm pr-10`}
                placeholder="Enter your password"
                name="login-pw-xyz789"
                autoComplete="off"
                data-lpignore="true"
                data-1p-ignore="true"
                data-form-type="other"
              />
            )}
          />
          <button
            type="button"
            onClick={() => setShowPassword((s) => !s)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--admin-muted-color,#64748B)] hover:text-[var(--admin-text-color,#0F172A)] transition-colors"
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
      </div>

      {/* Error / rate-limit message */}
      {(serverMessage || isLocked) && (
        <div
          role="alert"
          className={
            isLocked
              ? "p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-sm flex items-start gap-2"
              : "p-3 rounded-lg bg-red-50 border border-red-200 text-[var(--admin-danger,#EF4444)] text-sm"
          }
        >
          {isLocked && <Clock size={14} className="mt-0.5 flex-shrink-0" />}
          <span>{isLocked ? `Too many attempts. Try again in ${retryAfter}s.` : serverMessage}</span>
        </div>
      )}

      {/* Submit button */}
      <button
        type="submit"
        disabled={loading || isLocked}
        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--admin-primary,#003CBE)] text-[var(--admin-button-text,#FFFFFF)] font-medium text-sm hover:bg-[var(--admin-primary-hover,#002D96)] transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {loading ? (
          <span className="flex items-center gap-2">
            <Loader2 size={16} className="animate-spin" />
            Signing in...
          </span>
        ) : isLocked ? (
          <span className="flex items-center gap-2">
            <Clock size={16} />
            Try again in {retryAfter}s
          </span>
        ) : (
          <span className="flex items-center gap-2">
            <Zap size={16} />
            Sign in
          </span>
        )}
      </button>
    </form>
  );
}

function LoginTwoFactorForm({
  tempToken,
  retryAfter,
  isLocked,
  onRateLimit,
  onBack,
  onSuccess,
}: {
  tempToken: string;
  retryAfter: number;
  isLocked: boolean;
  onRateLimit: (secs: number) => void;
  onBack: () => void;
  onSuccess: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [rateError, setRateError] = useState("");

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useResettableForm<TwoFactorCodeValues>({
    schema: twoFactorCodeSchema,
    defaultValues: TWO_FA_DEFAULTS,
    resetKey: tempToken,
    onResetAuxiliary: () => setRateError(""),
  });

  const onValid = async (values: TwoFactorCodeValues) => {
    if (isLocked || loading) return;
    setLoading(true);
    setRateError("");
    try {
      const res = await fetch("/api/admin/auth/verify-2fa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tempToken,
          token: values.token.trim(),
        }),
      });
      const data = await res.json();

      if (res.status === 429 && typeof data.retryAfter === "number") {
        const secs = Math.max(1, Math.ceil(data.retryAfter));
        setRateError(`Too many attempts. Try again in ${secs}s.`);
        onRateLimit(secs);
        setLoading(false);
        return;
      }

      if (!data.ok) {
        applyServerErrors(data, setError, TWO_FA_FIELDS, "Invalid code");
        setLoading(false);
        return;
      }
      onSuccess();
    } catch {
      setError("root.serverError", { type: "server", message: "Network error" });
      setLoading(false);
    }
  };

  const serverMessage = rateError || errors.root?.serverError?.message || "";

  return (
    <form noValidate onSubmit={handleSubmit(onValid)} className="space-y-5">
      <div>
        <label
          htmlFor="2fa-code"
          className="block text-sm font-medium text-[var(--admin-text-color,#0F172A)] mb-1.5"
        >
          Authentication code
        </label>
        <input
          id="2fa-code"
          type="text"
          inputMode="numeric"
          aria-invalid={Boolean(errors.token)}
          className={`w-full px-3.5 py-3 !min-h-0 !h-auto rounded-lg bg-white border ${
            errors.token
              ? "border-[var(--admin-danger,#EF4444)] bg-red-50/30 focus:border-[var(--admin-danger,#EF4444)] focus:ring-2 focus:ring-[var(--admin-danger,#EF4444)]/10"
              : "border-[var(--admin-border-color,#E2E8F0)] focus:border-[var(--admin-primary,#003CBE)] focus:ring-2 focus:ring-[var(--admin-primary,#003CBE)]/10"
          } text-[var(--admin-text-color,#0F172A)] placeholder-[var(--admin-muted-color,#64748B)] focus:outline-none transition-colors text-center text-xl font-mono tracking-[0.4em]`}
          placeholder="000000"
          autoFocus
          autoComplete="one-time-code"
          {...register("token")}
        />
        {errors.token && (
          <p role="alert" className="text-[12px] font-medium text-[var(--admin-danger,#EF4444)] mt-1.5">
            {errors.token.message}
          </p>
        )}
        <p className="text-xs text-[var(--admin-muted-color,#64748B)] mt-2">
          Open your authenticator app and enter the 6-digit code. Lost
          your phone? Use one of your backup codes instead.
        </p>
      </div>

      {(serverMessage || isLocked) && (
        <div
          role="alert"
          className={
            isLocked
              ? "p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-sm flex items-start gap-2"
              : "p-3 rounded-lg bg-red-50 border border-red-200 text-[var(--admin-danger,#EF4444)] text-sm"
          }
        >
          {isLocked && <Clock size={14} className="mt-0.5 flex-shrink-0" />}
          <span>{isLocked ? `Too many attempts. Try again in ${retryAfter}s.` : serverMessage}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={loading || isLocked}
        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--admin-primary,#003CBE)] text-[var(--admin-button-text,#FFFFFF)] font-medium text-sm hover:bg-[var(--admin-primary-hover,#002D96)] transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {loading ? (
          <span className="flex items-center gap-2">
            <Loader2 size={16} className="animate-spin" />
            Verifying...
          </span>
        ) : isLocked ? (
          <span className="flex items-center gap-2">
            <Clock size={16} />
            Try again in {retryAfter}s
          </span>
        ) : (
          <span className="flex items-center gap-2">
            <Shield size={16} />
            Verify & continue
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={onBack}
        className="w-full flex items-center justify-center gap-1.5 text-sm text-[var(--admin-muted-color,#64748B)] hover:text-[var(--admin-primary,#003CBE)] transition-colors"
      >
        <ArrowLeft size={14} /> Back to login
      </button>
    </form>
  );
}

/**
 * REDESIGN — SuperAdmin Login (SaaS-style)
 *
 * Replaces the centered single-card layout with a modern SaaS split-screen:
 *   - LEFT: brand showcase panel (dark gradient + logo + tagline + feature bullets)
 *   - RIGHT: clean login card on a light background
 */
export default function SuperAdminLoginPage() {
  const router = useRouter();

  // ── Rate-limit countdown ────────────────────────────────────
  const [retryAfter, setRetryAfter] = useState(0);
  const retryTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (retryAfter <= 0) {
      if (retryTimerRef.current) {
        clearInterval(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      return;
    }
    if (!retryTimerRef.current) {
      retryTimerRef.current = setInterval(() => {
        setRetryAfter((s) => {
          if (s <= 1) {
            if (retryTimerRef.current) {
              clearInterval(retryTimerRef.current);
              retryTimerRef.current = null;
            }
            return 0;
          }
          return s - 1;
        });
      }, 1000);
    }
    return () => {
      if (retryTimerRef.current) {
        clearInterval(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    };
  }, [retryAfter]);

  // 2FA stage state
  const [stage, setStage] = useState<Stage>("credentials");
  const [tempToken, setTempToken] = useState<string>("");

  // Branding is static now — the DB-driven public-settings system was removed
  // with the rest of the site. The login page keeps a clean default look.
  const [loginCustom] = useState<{
    bgImage: string;
    studioLogoUrl: string;
    siteName: string;
  }>({ bgImage: "", studioLogoUrl: "", siteName: "" });

  useEffect(() => {
    fetch("/api/admin/auth/me")
      .then(async (r) => {
        const t = await r.text();
        return t && t.trim() ? JSON.parse(t) : { ok: false };
      })
      .then((data) => {
        if (data.ok) router.push("/superadmin/contact-cards");
      })
      .catch(() => {});
  }, [router]);

  const backToCredentials = () => {
    setStage("credentials");
    setTempToken("");
  };

  const isLocked = retryAfter > 0;

  return (
    <div className="vchitra-admin min-h-screen flex bg-[#F8FAFC]">
      <div className="hidden lg:flex lg:flex-1 relative overflow-hidden">
        {loginCustom.bgImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={loginCustom.bgImage}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <>
            {/* Same animated topographic background as the "card not found" page. */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  "radial-gradient(ellipse 80% 60% at 50% 0%, #0b1740 0%, rgba(11,23,64,0) 70%), #03050b",
              }}
            />
            <div className="absolute inset-0" aria-hidden="true">
              <Topography
                color="#4f7cff"
                lineCount={22}
                lineWidth={1.2}
                elevation={1}
                foreground={0.2}
                tilt={32}
                speed={0.25}
                direction="forward"
                glow={0.6}
                depthOfField={0.4}
                fog={0.35}
                hoverEffect="lift"
                clickEffect="pulse"
                majorLines
                scale={1}
                detail={0.35}
                morph={0.2}
                brightness={1}
                markers="none"
                glitch={0}
                opacity={1}
                mouseInteraction
                mouseRadius={1}
                mouseStrength={0.6}
                trail={0.3}
                parallax={0.5}
                intro
                lightMode={false}
              />
            </div>
            {/* Soft dark pool so the text stays readable over the moving lines. */}
            <div
              className="absolute inset-0 pointer-events-none"
              aria-hidden="true"
              style={{
                background:
                  "radial-gradient(ellipse 70% 45% at 40% 50%, rgba(3,5,11,0.72) 0%, rgba(3,5,11,0.35) 60%, rgba(3,5,11,0) 100%), linear-gradient(to bottom, rgba(3,5,11,0.5) 0%, rgba(3,5,11,0) 22%, rgba(3,5,11,0) 78%, rgba(3,5,11,0.65) 100%)",
              }}
            />
          </>
        )}
        {loginCustom.bgImage && (
          <div className="absolute inset-0 bg-black/50" />
        )}

        <div className="relative z-10 flex flex-col justify-between p-12 xl:p-16 w-full text-white h-full pointer-events-none">
          <div suppressHydrationWarning>
            {loginCustom.studioLogoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={loginCustom.studioLogoUrl}
                alt={loginCustom.siteName || "V-Chitra"}
                className="w-auto object-contain"
                style={{ height: "3.6rem" }}
                suppressHydrationWarning
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src="/img/logo/v-chitra-logo.png"
                alt="V-Chitra"
                className="w-auto object-contain"
                style={{ height: "3.6rem", filter: "brightness(0) invert(1)" }}
                suppressHydrationWarning
              />
            )}
          </div>

          <div className="max-w-lg">
            <p className="mb-4 text-[12px] font-medium uppercase tracking-[0.22em] text-[#8fb0ff]">
              V-Chitra Contact Cards
            </p>
            <h2
              className="text-4xl xl:text-[44px] font-semibold leading-[1.1] tracking-tight text-white"
              style={{ fontFamily: "Inter, system-ui, sans-serif" }}
            >
              Your contact card,
              <br />
              one scan away.
            </h2>
            <p className="mt-5 text-[16px] leading-relaxed text-white/70">
              Create beautiful digital contact cards for your team and share them with a simple link or QR code.
              Update a detail once and everyone who scans it sees the latest version.
            </p>
            <ul className="mt-8 space-y-4">
              {[
                { icon: QrCode, text: "A unique link and QR code for every team member" },
                { icon: RefreshCw, text: "Edit anytime — your card always stays up to date" },
                { icon: Smartphone, text: "Visitors save your details to their phone in one tap" },
              ].map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-3 text-[15px] text-white/80">
                  <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl border border-[#8fb0ff]/30 bg-[#4f7cff]/10 text-[#8fb0ff]">
                    <Icon size={17} />
                  </span>
                  {text}
                </li>
              ))}
            </ul>
            <a
              href="https://www.v-chitra.com"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "#ffffff" }}
              className="pointer-events-auto mt-8 inline-flex items-center gap-1.5 text-[14px] font-medium underline decoration-white/30 underline-offset-4 hover:decoration-white"
            >
              Visit www.v-chitra.com <ArrowUpRight size={15} />
            </a>
          </div>

          <div className="flex items-center justify-between text-xs text-white/40">
            <span suppressHydrationWarning>
              © {new Date().getFullYear()} {loginCustom.siteName || "V-Chitra Agency"}. All rights reserved.
            </span>
            <div className="flex items-center gap-1.5">
              <Shield size={12} />
              <span>Secure admin area</span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 sm:p-12 relative">
        <div className="lg:hidden absolute top-8 left-1/2 -translate-x-1/2" suppressHydrationWarning>
          {loginCustom.studioLogoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={loginCustom.studioLogoUrl}
              alt={loginCustom.siteName || "V-Chitra"}
              className="w-auto object-contain"
              style={{ height: "2.5rem" }}
              suppressHydrationWarning
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src="/img/logo/v-chitra-logo.png"
              alt="V-Chitra"
              className="w-auto object-contain"
              style={{ height: "2.5rem", filter: "brightness(0) invert(1)" }}
              suppressHydrationWarning
            />
          )}
        </div>

        <div className="w-full max-w-md">
          <div className="mb-8">
            <h1
              className="text-3xl font-bold tracking-tight text-[var(--admin-text-color,#0F172A)]"
              style={{ fontFamily: "Inter, system-ui, sans-serif" }}
            >
              {stage === "2fa" ? "Two-factor authentication" : "Welcome back"}
            </h1>
            <p className="text-sm mt-2 text-[var(--admin-muted-color,#64748B)]">
              {stage === "2fa"
                ? "Enter the code from your authenticator app to continue."
                : "Make your custom contact card — sign in to create, share and manage your team's digital cards."}
            </p>
          </div>

          {stage === "credentials" && (
            <LoginCredentialsForm
              retryAfter={retryAfter}
              isLocked={isLocked}
              onRateLimit={(secs) => setRetryAfter(secs)}
              on2faRequired={(tok) => {
                setTempToken(tok);
                setStage("2fa");
              }}
              onSuccess={() => router.push("/superadmin/contact-cards")}
            />
          )}

          {stage === "2fa" && (
            <LoginTwoFactorForm
              tempToken={tempToken}
              retryAfter={retryAfter}
              isLocked={isLocked}
              onRateLimit={(secs) => setRetryAfter(secs)}
              onBack={backToCredentials}
              onSuccess={() => router.push("/superadmin/contact-cards")}
            />
          )}

        </div>
      </div>
    </div>
  );
}
