"use client";

import { ComponentType, Fragment, ReactNode, forwardRef, useCallback, useEffect, useId, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Save } from "lucide-react";
import { AdminTooltip } from "./AdminActionControls";

export {
  AdminTooltip,
  AdminIconAction,
  AdminIconLink,
  AdminActionGroup,
  AdminViewModeToggle,
  AdminStatusPill,
  useAdminViewMode,
  ADMIN_LIST_ROW_CLASS,
  ADMIN_CARD_ITEM_CLASS,
  type AdminActionTone,
  type AdminActionSize,
  type AdminViewMode,
} from "./AdminActionControls";

export function AdminPageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between mb-6 sm:mb-7 gap-3 sm:gap-4">
      <div className="min-w-0">
        <h1 className="text-[24px] sm:text-[28px] font-bold text-[var(--admin-text-color,#0F172A)] leading-[1.2] tracking-tight">{title}</h1>
        {description && <p className="mt-1.5 sm:mt-2 text-[14px] text-[var(--admin-muted-color,#64748B)] leading-relaxed max-w-2xl">{description}</p>}
      </div>
      {action && <div className="flex-shrink-0 flex flex-wrap items-center gap-2">{action}</div>}
    </div>
  );
}

export function AdminCard({ title, dirty = false, action, children, className = "" }: { title?: string; dirty?: boolean; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={`bg-[var(--admin-card-bg,#FFF)] rounded-xl border border-[var(--admin-border-color,#E2E8F0)] shadow-[var(--admin-shadow-sm)] ${className}`}>
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[var(--admin-border-color,#E2E8F0)]">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-[15px] font-semibold text-[var(--admin-text-color,#0F172A)] tracking-tight">{title}</h3>
            {dirty && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-semibold flex-shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> Unsaved
              </span>
            )}
          </div>
          {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
        </div>
      )}
      <div className="p-4 sm:p-6">{children}</div>
    </div>
  );
}

export function AdminStatCard({ label, value, icon: Icon, color = "text-[var(--admin-primary,#003CBE)]", trend }: { label: string; value: number | string; icon: ComponentType<{ size?: number; className?: string }>; color?: string; trend?: { value: string; positive: boolean } }) {
  return (
    <div className="bg-[var(--admin-card-bg,#FFF)] rounded-xl border border-[var(--admin-border-color,#E2E8F0)] shadow-[var(--admin-shadow-sm)] p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[12px] text-[var(--admin-muted-color,#64748B)] font-medium uppercase tracking-[0.06em]">{label}</p>
          <p className="text-[26px] font-semibold text-[var(--admin-text-color,#0F172A)] mt-1.5 tabular-nums leading-none">{value}</p>
          {trend && (
            <p className={`text-[13px] font-medium mt-1.5 ${trend.positive ? "text-[var(--admin-success,#10B981)]" : "text-[var(--admin-danger,#EF4444)]"}`}>
              {trend.positive ? "+" : ""}{trend.value}
            </p>
          )}
        </div>
        <div className={`flex-shrink-0 p-2.5 rounded-lg ${color.includes("amber") || color.includes("warning") ? "bg-[var(--admin-warning,#F59E0B)]/[0.08]" : color.includes("red") || color.includes("danger") ? "bg-[var(--admin-danger,#EF4444)]/[0.08]" : color.includes("blue") || color.includes("primary") ? "bg-[var(--admin-primary,#003CBE)]/[0.08]" : color.includes("emerald") || color.includes("success") ? "bg-[var(--admin-success,#10B981)]/[0.08]" : "bg-[var(--admin-border-soft,#F1F5F9)]"}`}>
          <Icon size={20} className={color} />
        </div>
      </div>
    </div>
  );
}

export const AdminInput = forwardRef<
  HTMLInputElement,
  { label?: string; error?: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>
>(function AdminInput({ label, error, hint, value, ...props }, ref) {
  // Sanitize NaN values — when a caller does parseFloat("") and stores the
  // result, React warns "Received NaN for the `value` attribute". Coerce to
  // empty string so the input renders cleanly and stays editable.
  const sanitizedValue =
    value !== undefined
      ? typeof value === "number" && isNaN(value as number)
        ? ""
        : value
      : undefined;
  return (
    <div>
      {label && <label className="block text-[13px] font-medium text-[var(--admin-text-color,#0F172A)] mb-1.5">{label}</label>}
      <input
        ref={ref}
        {...props}
        {...(sanitizedValue !== undefined ? { value: sanitizedValue as React.InputHTMLAttributes<HTMLInputElement>["value"] } : {})}
        aria-invalid={error ? true : undefined}
        className={`w-full px-3.5 py-2.5 rounded-lg border text-[14px] text-[var(--admin-text-color,#0F172A)] placeholder-[var(--admin-muted-soft,#94A3B8)] transition-colors focus:outline-none focus:ring-2 ${error
            ? "border-[var(--admin-danger,#EF4444)] bg-red-50/20 focus:ring-red-500/15 focus:border-[var(--admin-danger,#EF4444)]"
            : "border-[var(--admin-border-color,#E2E8F0)] bg-white focus:ring-[var(--admin-primary,#003CBE)]/12 focus:border-[var(--admin-primary,#003CBE)]/40"
          } ${props.className || ""}`}
      />
      {hint && <p className="mt-1.5 text-[12px] text-[var(--admin-muted-color,#64748B)] leading-relaxed">{hint}</p>}
      {error && <p role="alert" className="mt-1.5 text-[12px] font-medium text-[var(--admin-danger,#EF4444)] leading-relaxed">{error}</p>}
    </div>
  );
});

export const AdminTextarea = forwardRef<
  HTMLTextAreaElement,
  { label?: string; error?: string; hint?: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(function AdminTextarea({ label, error, hint, ...props }, ref) {
  return (
    <div>
      {label && <label className="block text-[13px] font-medium text-[var(--admin-text-color,#0F172A)] mb-1.5">{label}</label>}
      <textarea
        ref={ref}
        {...props}
        aria-invalid={error ? true : undefined}
        className={`w-full px-3.5 py-2.5 rounded-lg border text-[14px] text-[var(--admin-text-color,#0F172A)] placeholder-[var(--admin-muted-soft,#94A3B8)] transition-colors focus:outline-none focus:ring-2 resize-none ${error
            ? "border-[var(--admin-danger,#EF4444)] bg-red-50/20 focus:ring-red-500/15 focus:border-[var(--admin-danger,#EF4444)]"
            : "border-[var(--admin-border-color,#E2E8F0)] bg-white focus:ring-[var(--admin-primary,#003CBE)]/12 focus:border-[var(--admin-primary,#003CBE)]/40"
          } ${props.className || ""}`}
      />
      {hint && <p className="mt-1.5 text-[12px] text-[var(--admin-muted-color,#64748B)] leading-relaxed">{hint}</p>}
      {error && <p role="alert" className="mt-1.5 text-[12px] font-medium text-[var(--admin-danger,#EF4444)] leading-relaxed">{error}</p>}
    </div>
  );
});

export function AdminLabel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <label className={`block text-[13px] font-medium text-[var(--admin-text-color,#0F172A)] mb-1.5 ${className}`}>{children}</label>;
}

export function AdminButton({ children, variant = "primary", loading, ...props }: { children: ReactNode; variant?: "primary" | "secondary" | "danger" | "ghost" | "outline"; loading?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const variants = {
    primary: "bg-[var(--admin-primary,#003CBE)] text-[var(--admin-button-text,#FFF)] hover:bg-[var(--admin-primary-hover,#002D96)] shadow-[var(--admin-shadow-sm)]",
    secondary: "bg-[var(--admin-secondary,#07CBFD)]/[0.06] text-[var(--admin-secondary,#07CBFD)] hover:bg-[var(--admin-secondary,#07CBFD)]/[0.12] border border-[var(--admin-secondary,#07CBFD)]/20",
    danger: "bg-[var(--admin-danger-light,#FEF2F2)] text-[var(--admin-danger,#EF4444)] hover:bg-red-100 border border-red-200/60",
    ghost: "bg-transparent text-[var(--admin-muted-color,#64748B)] hover:bg-[var(--admin-border-soft,#F1F5F9)] hover:text-[var(--admin-text-color,#0F172A)]",
    outline: "bg-white text-[var(--admin-text-color,#0F172A)] hover:bg-[var(--admin-border-soft,#F1F5F9)] border border-[var(--admin-border-color,#E2E8F0)]",
  };
  return (
    <button
      type="button"
      {...props}
      disabled={loading || props.disabled}
      className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-[14px] font-medium transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant]} ${props.className || ""}`}
    >
      {loading && <Loader2 size={14} className="animate-spin" />}
      {children}
    </button>
  );
}

export function AdminLoading({
  variant = "spinner",
  count,
}: {
  variant?: "spinner" | "table" | "grid" | "cards" | "form";
  count?: number;
} = {}) {
  if (variant === "table") {
    const rows = count ?? 6;
    return (
      <div className="bg-[var(--admin-card-bg,#FFF)] rounded-xl border border-[var(--admin-border-color,#E2E8F0)] shadow-sm overflow-hidden animate-pulse" aria-busy="true" aria-label="Loading table">
        <div className="h-11 bg-[var(--admin-border-soft,#F1F5F9)]/70 border-b border-[var(--admin-border-color,#E2E8F0)]" />
        <div className="divide-y divide-[var(--admin-border-color,#E2E8F0)]/60">
          {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-4 py-3.5">
              <div className="w-10 h-10 rounded-lg bg-[var(--admin-border-soft,#F1F5F9)] flex-shrink-0" />
              <div className="flex-1 space-y-2 min-w-0">
                <div className="h-3.5 w-1/3 rounded bg-[var(--admin-border-soft,#F1F5F9)]" />
                <div className="h-3 w-1/2 rounded bg-[var(--admin-border-soft,#F1F5F9)]/80" />
              </div>
              <div className="hidden sm:block h-6 w-16 rounded-md bg-[var(--admin-border-soft,#F1F5F9)]" />
              <div className="flex items-center gap-1.5">
                <div className="w-8 h-8 rounded-lg bg-[var(--admin-border-soft,#F1F5F9)]" />
                <div className="w-8 h-8 rounded-lg bg-[var(--admin-border-soft,#F1F5F9)]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (variant === "grid") {
    const cards = count ?? 6;
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse" aria-busy="true" aria-label="Loading grid">
        {Array.from({ length: cards }).map((_, i) => (
          <div key={i} className="rounded-xl border border-[var(--admin-border-color,#E2E8F0)] bg-white p-4 space-y-3">
            <div className="h-32 rounded-lg bg-[var(--admin-border-soft,#F1F5F9)]" />
            <div className="h-4 w-2/3 rounded bg-[var(--admin-border-soft,#F1F5F9)]" />
            <div className="h-3 w-5/6 rounded bg-[var(--admin-border-soft,#F1F5F9)]/80" />
            <div className="flex items-center justify-between pt-3 border-t border-[var(--admin-border-color,#E2E8F0)]">
              <div className="h-6 w-16 rounded-md bg-[var(--admin-border-soft,#F1F5F9)]" />
              <div className="flex gap-1.5">
                <div className="w-8 h-8 rounded-lg bg-[var(--admin-border-soft,#F1F5F9)]" />
                <div className="w-8 h-8 rounded-lg bg-[var(--admin-border-soft,#F1F5F9)]" />
              </div>
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (variant === "cards") {
    const rows = count ?? 4;
    return (
      <div className="space-y-3 animate-pulse" aria-busy="true" aria-label="Loading items">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="rounded-xl border border-[var(--admin-border-color,#E2E8F0)] bg-white p-4 flex items-center gap-4">
            <div className="w-12 h-12 rounded-lg bg-[var(--admin-border-soft,#F1F5F9)] flex-shrink-0" />
            <div className="flex-1 space-y-2 min-w-0">
              <div className="h-4 w-1/3 rounded bg-[var(--admin-border-soft,#F1F5F9)]" />
              <div className="h-3 w-2/3 rounded bg-[var(--admin-border-soft,#F1F5F9)]/80" />
            </div>
            <div className="flex gap-1.5">
              <div className="w-8 h-8 rounded-lg bg-[var(--admin-border-soft,#F1F5F9)]" />
              <div className="w-8 h-8 rounded-lg bg-[var(--admin-border-soft,#F1F5F9)]" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (variant === "form") {
    const sections = count ?? 2;
    return (
      <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading form">
        {Array.from({ length: sections }).map((_, i) => (
          <div key={i} className="rounded-xl border border-[var(--admin-border-color,#E2E8F0)] bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--admin-border-color,#E2E8F0)] flex items-center justify-between">
              <div className="h-4 w-40 rounded bg-[var(--admin-border-soft,#F1F5F9)]" />
              <div className="h-8 w-20 rounded-lg bg-[var(--admin-border-soft,#F1F5F9)]" />
            </div>
            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
              {Array.from({ length: 4 }).map((__, j) => (
                <div key={j} className="space-y-2">
                  <div className="h-3 w-24 rounded bg-[var(--admin-border-soft,#F1F5F9)]" />
                  <div className="h-10 w-full rounded-lg bg-[var(--admin-border-soft,#F1F5F9)]/80" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center py-12" aria-busy="true" aria-label="Loading">
      <Loader2 size={24} className="animate-spin text-[var(--admin-primary,#003CBE)]" />
    </div>
  );
}

export function AdminEmptyState({ icon: Icon, message, subtext }: { icon: ComponentType<{ size?: number; className?: string }>; message: string; subtext?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-14 h-14 rounded-xl bg-[var(--admin-border-soft,#F1F5F9)] flex items-center justify-center mb-4">
        <Icon size={26} className="text-[var(--admin-muted-soft,#94A3B8)]" />
      </div>
      <p className="text-[15px] font-medium text-[var(--admin-text-color,#0F172A)]">{message}</p>
      {subtext && <p className="text-[13px] text-[var(--admin-muted-color,#64748B)] mt-1 max-w-sm leading-relaxed">{subtext}</p>}
    </div>
  );
}

export function AdminFormRow({ label, children, hint, error }: { label: string; children: ReactNode; hint?: string; error?: string }) {
  return (
    <div>
      <AdminLabel>{label}</AdminLabel>
      {children}
      {hint && <p className="mt-1.5 text-[12px] text-[var(--admin-muted-color,#64748B)] leading-relaxed">{hint}</p>}
      {error && <p role="alert" className="mt-1.5 text-[12px] font-medium text-[var(--admin-danger,#EF4444)] leading-relaxed">{error}</p>}
    </div>
  );
}

export function AdminToggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <div className="flex items-center gap-3 cursor-pointer" onClick={(e) => { e.stopPropagation(); onChange(!checked); }}>
      <div
        role="switch"
        aria-checked={checked}
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onChange(!checked); } }}
        className={`relative inline-flex h-[22px] w-[40px] items-center rounded-full transition-colors ${checked ? "bg-[var(--admin-primary,#003CBE)]" : "bg-[var(--admin-border-color,#E2E8F0)]"
          }`}
      >
        <span className={`inline-block h-[16px] w-[16px] transform rounded-full bg-white transition-transform shadow-sm ${checked ? "translate-x-[22px]" : "translate-x-[3px]"
          }`} />
      </div>
      {label && <span className="text-[14px] text-[var(--admin-text-color,#0F172A)]">{label}</span>}
    </div>
  );
}

export function SeoStrengthBadge({ strength }: { strength: "empty" | "weak" | "fair" | "good" }) {
  const meta = {
    empty: { label: "Not set", color: "#64748B", bg: "#F1F5F9" },
    weak: { label: "Weak", color: "#EF4444", bg: "#FEF2F2" },
    fair: { label: "Fair", color: "#F59E0B", bg: "#FFFBEB" },
    good: { label: "Good", color: "#10B981", bg: "#ECFDF5" },
  };
  const m = meta[strength];
  return (
    <span
      className="inline-flex items-center gap-1 px-2.5 py-[3px] rounded-full text-[13px] font-semibold"
      style={{ color: m.color, backgroundColor: m.bg }}
    >
      {m.label}
    </span>
  );
}

export function AdminToast({
  message,
  type,
  onClose,
  duration,
}: {
  message: string;
  type: "success" | "error";
  onClose: () => void;
  /** Auto-dismiss delay in ms. Defaults to 4500ms (success) / 6500ms (error). Set 0 to disable. */
  duration?: number;
}) {
  const [paused, setPaused] = useState(false);
  const resolvedDuration = duration ?? (type === "error" ? 6500 : 4500);

  useEffect(() => {
    if (paused || resolvedDuration <= 0) return;
    const timer = window.setTimeout(onClose, resolvedDuration);
    return () => window.clearTimeout(timer);
  }, [paused, resolvedDuration, onClose, message, type]);

  return (
    <div
      role="status"
      aria-live={type === "error" ? "assertive" : "polite"}
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-md z-[60] animate-in slide-in-from-bottom-2"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div
        className={`flex items-center gap-2.5 pl-3.5 pr-2.5 py-2.5 rounded-xl shadow-[var(--admin-shadow-lg)] border ${
          type === "success"
            ? "bg-[var(--admin-success,#10B981)] border-emerald-400/30 text-white"
            : "bg-[var(--admin-danger,#EF4444)] border-red-400/30 text-white"
        }`}
      >
        {type === "success" ? (
          <CheckCircle2 size={16} className="flex-shrink-0" />
        ) : (
          <AlertCircle size={16} className="flex-shrink-0" />
        )}
        <span className="flex-1 text-[14px] font-medium break-words leading-snug">{message}</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss notification"
          className="p-1 rounded-lg hover:bg-white/20 text-white/90 hover:text-white transition-colors flex-shrink-0"
        >
          <CloseIcon size={14} />
        </button>
      </div>
    </div>
  );
}

export function AdminDirtySaveBar({
  dirty,
  saving = false,
  formId,
  onSave,
  onReset,
  label = "You have unsaved changes",
  saveLabel = "Save Changes",
}: {
  dirty: boolean;
  saving?: boolean;
  formId?: string;
  onSave?: () => void;
  onReset?: () => void;
  label?: string;
  saveLabel?: string;
}) {
  if (!dirty) return null;
  return (
    <div className="fixed bottom-4 left-4 right-4 lg:left-[264px] z-30 flex justify-center pointer-events-none">
      <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl border border-amber-200 bg-white/95 backdrop-blur-md shadow-[0_12px_32px_rgba(15,23,42,0.14)] max-w-2xl w-full">
        <div className="flex items-center gap-2.5 text-[14px] font-medium text-[var(--admin-text-color,#0F172A)]">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-pulse flex-shrink-0" />
          <span>{label}</span>
        </div>
        <div className="flex items-center gap-2 ml-auto">
          {onReset && (
            <AdminButton type="button" variant="ghost" onClick={onReset} disabled={saving}>
              Discard
            </AdminButton>
          )}
          <AdminButton
            type={formId ? "submit" : "button"}
            form={formId}
            onClick={formId ? undefined : onSave}
            loading={saving}
          >
            <Save size={14} /> {saveLabel}
          </AdminButton>
        </div>
      </div>
    </div>
  );
}

export function AdminBadge({ children, variant = "default" }: { children: ReactNode; variant?: "default" | "success" | "warning" | "danger" | "info" }) {
  const variants = {
    default: "bg-[var(--admin-border-soft,#F1F5F9)] text-[var(--admin-muted-color,#64748B)]",
    success: "bg-[var(--admin-success,#10B981)]/[0.08] text-[var(--admin-success,#10B981)]",
    warning: "bg-[var(--admin-warning,#F59E0B)]/[0.08] text-[var(--admin-warning,#F59E0B)]",
    danger: "bg-[var(--admin-danger,#EF4444)]/[0.08] text-[var(--admin-danger,#EF4444)]",
    info: "bg-[var(--admin-secondary,#07CBFD)]/[0.08] text-[var(--admin-secondary,#07CBFD)]",
  };
  return (
    <span className={`inline-flex items-center px-2.5 py-[2px] rounded-full text-[13px] font-semibold ${variants[variant]}`}>
      {children}
    </span>
  );
}

export function AdminDivider({ label }: { label?: string }) {
  if (label) {
    return (
      <div className="flex items-center gap-3 my-4">
        <div className="flex-1 h-px bg-[var(--admin-border-color,#E2E8F0)]" />
        <span className="text-[12px] text-[var(--admin-muted-color,#64748B)] font-medium uppercase tracking-[0.06em]">{label}</span>
        <div className="flex-1 h-px bg-[var(--admin-border-color,#E2E8F0)]" />
      </div>
    );
  }
  return <div className="h-px bg-[var(--admin-border-color,#E2E8F0)] my-4" />;
}

/* ─── Color Input with inline preview swatch ─── */
export function ColorInput({ label, value, onChange, error }: { label: string; value: string; onChange: (v: string) => void; error?: string }) {
  const isValidColor = /^#[0-9a-fA-F]{3,8}$/.test(value);
  // useId gives each instance a stable unique id so the <label htmlFor> ↔
  // <input id> link works correctly even when the same `label` text appears
  // multiple times on the page (e.g. "Stop 1 (0%)" repeats across the Text,
  // Hero, and Card gradient editor cards). Without this, duplicate ids would
  // make clicking the swatch open the FIRST matching picker, not the right one.
  const inputId = useId();
  // The native color picker is triggered by clicking the swatch itself — the
  // hidden <input type="color"> is wrapped by a <label> so the swatch becomes
  // the click target. This removes the separate "Pick" button that previously
  // sat beside the hex field and bled out of narrow grid columns (the 3-column
  // gradient editor grid left no room for the button).
  return (
    <div>
      <AdminLabel>{label}</AdminLabel>
      <div className="flex items-center gap-2">
        <AdminTooltip content={isValidColor ? `Click to pick — ${value}` : "Click to pick a color"}>
          <label
            htmlFor={inputId}
            className="relative w-9 h-9 rounded-lg border-2 border-[var(--admin-border-color,#E2E8F0)] flex-shrink-0 shadow-sm transition-colors cursor-pointer hover:border-[var(--admin-primary,#003CBE)]/40 block"
            style={{ backgroundColor: isValidColor ? value : "#F1F5F9" }}
          >
            <input
              type="color"
              value={isValidColor ? value : "#000000"}
              onChange={(e) => onChange(e.target.value)}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              id={inputId}
            />
          </label>
        </AdminTooltip>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="#000000"
          aria-invalid={error ? true : undefined}
          className={`flex-1 min-w-0 px-3 py-[9px] rounded-lg border text-[14px] text-[var(--admin-text-color,#0F172A)] placeholder-[var(--admin-muted-color,#64748B)] transition-colors focus:outline-none focus:ring-2 ${error
              ? "border-[var(--admin-danger,#EF4444)] bg-red-50/20 focus:ring-red-500/15 focus:border-[var(--admin-danger,#EF4444)]"
              : "border-[var(--admin-border-color,#E2E8F0)] bg-white focus:ring-[var(--admin-primary,#003CBE)]/8 focus:border-[var(--admin-primary,#003CBE)]/30"
            }`}
        />
      </div>
      {error && <p role="alert" className="mt-1.5 text-[12px] font-medium text-[var(--admin-danger,#EF4444)] leading-relaxed">{error}</p>}
    </div>
  );
}

export const AdminSelect = forwardRef<
  HTMLSelectElement,
  { label?: string; options: { value: string; label: string }[]; value?: string; onChange?: (v: string) => void; onBlur?: React.FocusEventHandler<HTMLSelectElement>; name?: string; placeholder?: string; error?: string; disabled?: boolean; className?: string }
>(function AdminSelect({ label, options, value, onChange, onBlur, name, placeholder, error, disabled, className = "" }, ref) {
  return (
    <div>
      {label && <label className="block text-[14px] font-medium text-[var(--admin-text-color,#0F172A)] mb-1.5">{label}</label>}
      <select
        ref={ref}
        name={name}
        value={value}
        disabled={disabled}
        onBlur={onBlur}
        onChange={(e) => onChange?.(e.target.value)}
        aria-invalid={error ? true : undefined}
        className={`w-full px-3.5 py-[9px] rounded-lg border text-[14px] text-[var(--admin-text-color,#0F172A)] focus:outline-none focus:ring-2 transition-colors ${error
            ? "border-[var(--admin-danger,#EF4444)] bg-red-50/20 focus:ring-red-500/15 focus:border-[var(--admin-danger,#EF4444)]"
            : "border-[var(--admin-border-color,#E2E8F0)] bg-white focus:ring-[var(--admin-primary,#003CBE)]/8 focus:border-[var(--admin-primary,#003CBE)]/30"
          } ${className}`}
      >
        {placeholder && <option value="" className="text-[var(--admin-muted-color,#64748B)]">{placeholder}</option>}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>{opt.label}</option>
        ))}
      </select>
      {error && <p role="alert" className="mt-1.5 text-[12px] font-medium text-[var(--admin-danger,#EF4444)] leading-relaxed">{error}</p>}
    </div>
  );
});

/**
 * ─── AdminTabs ──────────────────────────────────────────────────────────
 * Shared tab strip for the admin panel. Standardizes the look + behavior
 * that was previously copy-pasted in three slightly different forms by
 * /superadmin/seo, /superadmin/global-settings, and /superadmin/section-divider
 * (different border radius, different padding, different active-state
 * styling, different shadow on the active pill). All three now share this
 * single component so a future restyle only has to happen in one place.
 *
 * Usage:
 *   <AdminTabs
 *     tabs={[
 *       { key: "branding", label: "Branding", icon: Globe },
 *       { key: "homepage", label: "HomePage", icon: Home },
 *     ]}
 *     active={activeTab}
 *     onChange={setActiveTab}
 *   />
 */
export function AdminTabs<T extends string>({
  tabs,
  active,
  onChange,
}: {
  tabs: { key: T; label: string; icon?: React.ComponentType<{ size?: number; className?: string }> }[];
  active: T;
  onChange: (key: T) => void;
}) {
  return (
    <div className="flex gap-1 mb-6 bg-[var(--admin-card-bg,#FFF)] rounded-xl border border-[var(--admin-border-color,#E2E8F0)] p-1.5 overflow-x-auto">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = tab.key === active;
        return (
          <button
            key={tab.key}
            type="button"
            onClick={() => onChange(tab.key)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-[15px] font-medium whitespace-nowrap transition-all ${isActive
                ? "bg-[var(--admin-primary,#003CBE)] text-[var(--admin-button-text,#FFF)] shadow-md shadow-[var(--admin-primary,#003CBE)]/10"
                : "text-[var(--admin-muted-color,#64748B)] hover:text-[var(--admin-text-color,#0F172A)] hover:bg-[var(--admin-border-soft,#F1F5F9)]"
              }`}
          >
            {Icon && <Icon size={15} className={isActive ? "opacity-100" : "opacity-70"} />}
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * ─── AdminModal ─────────────────────────────────────────────────────────
 * Shared modal shell for the admin panel. Previously, every CRUD page
 * (users, clients, qualifications, experience, awards, core-values,
 * process, site-stats, blog, projects, services, footer, global-settings)
 * copy-pasted roughly the same fixed-overlay + centered-card + sticky-header
 * + sticky-footer markup, with subtle drifts in max-width, border color,
 * and header text size. All of those should now use this component so the
 * look stays consistent.
 *
 * Pass `title` for the header, `onClose` for the × button, and `footer`
 * for the action buttons row. The body is scrollable.
 *
 * : removed `onClick={onClose}` from the backdrop overlay.
 * Previously, clicking anywhere on the dark backdrop (outside the
 * modal card) would close the modal — this was causing accidental
 * closes when admins clicked slightly outside the card while editing.
 * The modal now closes ONLY via the × button (line below) or the
 * Cancel button in the footer. The `stopPropagation` on the inner card
 * is kept as defense-in-depth (though it's no longer strictly needed
 * since the backdrop no longer has an onClick handler).
 */
export function AdminModal({
  open,
  onClose,
  onBeforeClose,
  isDirty = false,
  title,
  children,
  footer,
  size = "lg",
  bodyClassName,
}: {
  open: boolean;
  onClose: () => void;
  /** Optional guard called before closing via × or Escape; return false to cancel close. */
  onBeforeClose?: () => Promise<boolean> | boolean;
  /** Shows a subtle "Unsaved" indicator next to the title when true. */
  isDirty?: boolean;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl" | "xxl" | "xxxl";
  bodyClassName?: string;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closingRef = useRef(false);

  const requestClose = useCallback(async () => {
    if (closingRef.current) return;
    if (onBeforeClose) {
      closingRef.current = true;
      try {
        const allow = await onBeforeClose();
        if (!allow) return;
      } finally {
        closingRef.current = false;
      }
    }
    onClose();
  }, [onBeforeClose, onClose]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Only close if this modal is the topmost dialog on screen (so ConfirmDialog / MediaLibraryModal handles Escape first)
      const dialogs = document.querySelectorAll('[role="dialog"], [role="alertdialog"]');
      if (dialogs.length > 0 && dialogs[dialogs.length - 1] !== dialogRef.current) return;
      e.preventDefault();
      void requestClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, requestClose]);

  if (!open) return null;
  const sizeClass = {
    sm: "max-w-md",
    md: "max-w-xl",
    lg: "max-w-3xl",
    xl: "max-w-5xl",
    xxl: "max-w-7xl",
    xxxl: "max-w-[96rem]",
  }[size];
  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 flex items-stretch sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`bg-[var(--admin-card-bg,#FFF)] rounded-none sm:rounded-xl shadow-2xl w-full ${sizeClass} h-[100dvh] sm:h-auto max-h-[100dvh] sm:max-h-[94vh] my-0 sm:my-6 flex flex-col overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[var(--admin-border-color,#E2E8F0)]">
          <div className="flex items-center gap-2 min-w-0">
            <h3 id={titleId} className="text-[16px] sm:text-[17px] font-semibold text-[var(--admin-text-color,#0F172A)] truncate">{title}</h3>
            {isDirty && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-semibold flex-shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> Unsaved
              </span>
            )}
          </div>
          <AdminTooltip content="Close (Esc)">
            <button
              type="button"
              onClick={() => void requestClose()}
              className="p-2 rounded-lg text-[var(--admin-muted-color,#64748B)] hover:text-[var(--admin-text-color,#0F172A)] hover:bg-[var(--admin-border-soft,#F1F5F9)] transition-colors flex-shrink-0"
              aria-label="Close"
            >
              <CloseIcon size={18} />
            </button>
          </AdminTooltip>
        </div>
        <div className={`flex-1 min-h-0 ${bodyClassName || "p-4 sm:p-6 space-y-4 overflow-y-auto"}`}>{children}</div>
        {footer && (
          <div className="flex flex-wrap justify-end gap-2 sm:gap-3 max-sm:[&>*]:flex-1 max-sm:[&>*]:justify-center px-4 sm:px-6 py-3.5 sm:py-4 border-t border-[var(--admin-border-color,#E2E8F0)] bg-[var(--admin-border-soft,#F1F5F9)]/50">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

// Local alias to avoid pulling X from lucide-react at the top of this file
// (keeps the import section clean — AdminModal is the only consumer).
function CloseIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

/**
 * ─── AdminTable ───────────────────────────────────────────────────────
 * Standardized table primitive for CRUD list views.
 */
export type AdminTableColumn<T> = {
  key: string;
  header: React.ReactNode;
  render: (row: T) => React.ReactNode;
  align?: "left" | "center" | "right";
  width?: string;
  className?: string;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function AdminTable<T extends Record<string, any> = any>({
  columns, rows, getRowKey, onRowClick, isRowExpanded, renderExpandedRow, emptyState, className = "",
}: {
  columns: AdminTableColumn<T>[];
  rows: T[];
  getRowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  isRowExpanded?: (row: T) => boolean;
  renderExpandedRow?: (row: T) => ReactNode;
  emptyState?: ReactNode;
  className?: string;
}) {
  const alignClass = (a?: "left" | "center" | "right") =>
    a === "right" ? "text-right" : a === "center" ? "text-center" : "text-left";
  return (
    <div className={`bg-[var(--admin-card-bg,#FFF)] rounded-xl border border-[var(--admin-border-color,#E2E8F0)] shadow-sm overflow-hidden ${className}`}>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b border-[var(--admin-border-color,#E2E8F0)] bg-[var(--admin-border-soft,#F1F5F9)]/70">
              {columns.map((col) => (
                <th key={col.key} className={`px-4 py-3 text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--admin-muted-color,#64748B)] ${alignClass(col.align)} ${col.className || ""}`} style={col.width ? { width: col.width } : undefined}>
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-12 text-center">
                  {emptyState || <p className="text-[15px] text-[var(--admin-muted-color,#64748B)]">No items found.</p>}
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const expanded = isRowExpanded?.(row) ?? false;
                return (
                  <Fragment key={getRowKey(row)}>
                    <tr onClick={onRowClick ? () => onRowClick(row) : undefined}
                      className={`border-b border-[var(--admin-border-color,#E2E8F0)]/60 last:border-b-0 transition-colors duration-150 hover:bg-[var(--admin-border-soft,#F1F5F9)]/55 ${onRowClick ? "cursor-pointer" : ""}`}>
                      {columns.map((col) => (
                        <td key={col.key} className={`px-4 py-3 text-[14px] text-[var(--admin-text-color,#0F172A)] align-middle ${alignClass(col.align)} ${col.className || ""}`}>
                          {col.render(row)}
                        </td>
                      ))}
                    </tr>
                    {expanded && renderExpandedRow && (
                      <tr className="border-b border-[var(--admin-border-color,#E2E8F0)]/60 last:border-b-0 bg-[var(--admin-border-soft,#F1F5F9)]/40">
                        <td colSpan={columns.length} className="p-4">
                          {renderExpandedRow(row)}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * ─── AdminPagination ─────────────────────────────────────────────────
 */
export function AdminPagination({ page, pageSize, total, onChange }: {
  page: number; pageSize: number; total: number; onChange: (page: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(0, page), totalPages - 1);
  const start = total === 0 ? 0 : safePage * pageSize + 1;
  const end = Math.min(total, (safePage + 1) * pageSize);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 mt-4">
      <p className="text-[14px] text-[var(--admin-muted-color,#64748B)]">
        {total === 0 ? "No results" : `Showing ${start}–${end} of ${total}`}
      </p>
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => onChange(safePage - 1)} disabled={safePage === 0}
          className="px-3 py-1.5 rounded-lg text-[14px] font-medium border border-[var(--admin-border-color,#E2E8F0)] bg-white text-[var(--admin-text-color,#0F172A)] hover:bg-[var(--admin-border-soft,#F1F5F9)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
          ← Prev
        </button>
        <span className="text-[14px] text-[var(--admin-muted-color,#64748B)] tabular-nums">
          {safePage + 1} / {totalPages}
        </span>
        <button type="button" onClick={() => onChange(safePage + 1)} disabled={safePage >= totalPages - 1}
          className="px-3 py-1.5 rounded-lg text-[14px] font-medium border border-[var(--admin-border-color,#E2E8F0)] bg-white text-[var(--admin-text-color,#0F172A)] hover:bg-[var(--admin-border-soft,#F1F5F9)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
          Next →
        </button>
      </div>
    </div>
  );
}

/**
 * ─── AdminToolbar ────────────────────────────────────────────────────
 */
export function AdminToolbar({ search, sort, actions, className = "" }: {
  search?: { value: string; onChange: (v: string) => void; placeholder?: string };
  sort?: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] };
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-3 flex-wrap mb-4 p-3 rounded-lg bg-[var(--admin-card-bg,#FFF)] border border-[var(--admin-border-color,#E2E8F0)] ${className}`}>
      {search && (
        <div className="relative flex-1 min-w-0 w-full sm:w-auto sm:min-w-[200px]">
          <ToolbarSearchIcon size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--admin-muted-color,#64748B)]" />
          <input type="text" value={search.value} onChange={(e) => search.onChange(e.target.value)} placeholder={search.placeholder || "Search..."}
            className="w-full pl-9 pr-3 py-[7px] rounded-lg border border-[var(--admin-border-color,#E2E8F0)] bg-white text-[14px] text-[var(--admin-text-color,#0F172A)] placeholder-[var(--admin-muted-color,#64748B)] focus:outline-none focus:ring-2 focus:ring-[var(--admin-primary,#003CBE)]/8 focus:border-[var(--admin-primary,#003CBE)]/30 transition-colors" />
        </div>
      )}
      {sort && (
        <select value={sort.value} onChange={(e) => sort.onChange(e.target.value)}
          className="w-full sm:w-auto px-3 py-[7px] rounded-lg border border-[var(--admin-border-color,#E2E8F0)] bg-white text-[14px] text-[var(--admin-text-color,#0F172A)] focus:outline-none focus:ring-2 focus:ring-[var(--admin-primary,#003CBE)]/8 focus:border-[var(--admin-primary,#003CBE)]/30 transition-colors">
          {sort.options.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      )}
      {actions && <div className="sm:ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

function ToolbarSearchIcon({ size = 14, className = "" }: { size?: number; className?: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}
