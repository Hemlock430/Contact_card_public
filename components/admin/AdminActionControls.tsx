"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { LayoutGrid, List } from "lucide-react";

export type AdminViewMode = "grid" | "list";

export type AdminActionTone =
  | "default"
  | "primary"
  | "success"
  | "warning"
  | "danger"
  | "active"
  | "overlay"
  | "overlay-success"
  | "overlay-danger";

export type AdminActionSize = "sm" | "md";

export const ADMIN_LIST_ROW_CLASS =
  "rounded-xl border border-[var(--admin-border-color,#E2E8F0)] bg-[var(--admin-card-bg,#FFF)] shadow-[var(--admin-shadow-sm)] transition-all duration-150 hover:border-[var(--admin-primary,#003CBE)]/25 hover:bg-[var(--admin-border-soft,#F1F5F9)]/40";

export const ADMIN_CARD_ITEM_CLASS =
  "rounded-xl border border-[var(--admin-border-color,#E2E8F0)] bg-[var(--admin-card-bg,#FFF)] shadow-[var(--admin-shadow-sm)] transition-all duration-150 hover:border-[var(--admin-primary,#003CBE)]/25 hover:shadow-md";

const TONE_CLASSES: Record<AdminActionTone, string> = {
  default:
    "text-[var(--admin-muted-color,#64748B)] hover:text-[var(--admin-primary,#003CBE)] hover:bg-[var(--admin-primary,#003CBE)]/[0.08] hover:border-[var(--admin-primary,#003CBE)]/20",
  primary:
    "text-[var(--admin-primary,#003CBE)] bg-[var(--admin-primary,#003CBE)]/[0.06] border-[var(--admin-primary,#003CBE)]/20 hover:bg-[var(--admin-primary,#003CBE)]/[0.12] hover:border-[var(--admin-primary,#003CBE)]/30",
  success:
    "text-[var(--admin-muted-color,#64748B)] hover:text-emerald-600 hover:bg-emerald-50 hover:border-emerald-200",
  warning:
    "text-[var(--admin-muted-color,#64748B)] hover:text-amber-600 hover:bg-amber-50 hover:border-amber-200",
  danger:
    "text-[var(--admin-muted-color,#64748B)] hover:text-red-600 hover:bg-red-50 hover:border-red-200",
  active:
    "text-[var(--admin-primary,#003CBE)] bg-[var(--admin-primary,#003CBE)]/10 border-[var(--admin-primary,#003CBE)]/25 hover:bg-[var(--admin-primary,#003CBE)]/15",
  overlay:
    "bg-white/90 text-[var(--admin-text-color,#0F172A)] border-white/60 shadow-sm hover:bg-white hover:text-[var(--admin-primary,#003CBE)]",
  "overlay-success":
    "bg-white/90 text-emerald-600 border-white/60 shadow-sm hover:bg-white hover:text-emerald-700",
  "overlay-danger":
    "bg-white/90 text-red-500 border-white/60 shadow-sm hover:bg-white hover:text-red-600",
};

const SIZE_CLASSES: Record<AdminActionSize, string> = {
  sm: "w-7 h-7 [&>svg]:w-[14px] [&>svg]:h-[14px]",
  md: "w-8 h-8 [&>svg]:w-[15px] [&>svg]:h-[15px]",
};

/**
 * Portal-rendered instant hover & focus tooltip.
 * Uses explicit pixel sizing so rendering into document.body stays immune to
 * template.css's 10px root rem scaler and never clips inside overflow containers.
 */
export function AdminTooltip({
  content,
  children,
  disabledTrigger = false,
  className = "",
}: {
  content?: string | null;
  children: ReactNode;
  disabledTrigger?: boolean;
  className?: string;
}) {
  const triggerRef = useRef<HTMLSpanElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const tooltipId = useId();
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    below: boolean;
  }>({ top: 0, left: 0, below: false });

  const trimmed = (content || "").trim();

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const tipWidth = tooltipRef.current?.offsetWidth ?? 140;
    const tipHeight = tooltipRef.current?.offsetHeight ?? 28;
    const margin = 10;

    const below = rect.top < tipHeight + margin + 8;
    const top = below ? rect.bottom + 8 : rect.top - tipHeight - 8;
    const halfW = tipWidth / 2;
    const rawCenter = rect.left + rect.width / 2;
    const clampedCenter = Math.max(
      halfW + margin,
      Math.min(window.innerWidth - halfW - margin, rawCenter),
    );
    setCoords({ top, left: clampedCenter, below });
  }, []);

  const show = useCallback(() => {
    if (!trimmed) return;
    setOpen(true);
  }, [trimmed]);

  const hide = useCallback(() => {
    setOpen(false);
  }, []);

  useLayoutEffect(() => {
    if (!open || !trimmed) return;
    updatePosition();
  }, [open, trimmed, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onScrollOrResize = () => setOpen(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!trimmed) {
    return <>{children}</>;
  }

  return (
    <>
      <span
        ref={triggerRef}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocusCapture={show}
        onBlurCapture={hide}
        aria-describedby={open ? tooltipId : undefined}
        className={`inline-flex ${disabledTrigger ? "cursor-not-allowed" : ""} ${className}`}
      >
        {children}
      </span>
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={tooltipRef}
            id={tooltipId}
            role="tooltip"
            style={{
              position: "fixed",
              top: `${coords.top}px`,
              left: `${coords.left}px`,
              transform: "translateX(-50%)",
              zIndex: 120,
              fontSize: "12px",
              lineHeight: "16px",
              padding: "5px 10px",
              maxWidth: "260px",
            }}
            className="pointer-events-none select-none rounded-[7px] bg-[#0F172A] text-white font-medium text-center shadow-[0_8px_20px_rgba(15,23,42,0.28)] border border-white/10"
          >
            {trimmed}
          </div>,
          document.body,
        )}
    </>
  );
}

export function AdminIconAction({
  tooltip,
  tone = "default",
  size = "md",
  disabled,
  className = "",
  children,
  ...props
}: {
  tooltip: string;
  tone?: AdminActionTone;
  size?: AdminActionSize;
  children: ReactNode;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "title">) {
  return (
    <AdminTooltip content={tooltip} disabledTrigger={Boolean(disabled)}>
      <button
        type="button"
        disabled={disabled}
        aria-label={props["aria-label"] || tooltip}
        className={`inline-flex items-center justify-center rounded-lg border border-transparent transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[var(--admin-primary,#003CBE)]/20 enabled:hover:-translate-y-[1px] disabled:opacity-35 disabled:pointer-events-none ${SIZE_CLASSES[size]} ${TONE_CLASSES[tone]} ${className}`}
        {...props}
      >
        {children}
      </button>
    </AdminTooltip>
  );
}

export function AdminIconLink({
  tooltip,
  href,
  external = false,
  tone = "default",
  size = "md",
  className = "",
  children,
}: {
  tooltip: string;
  href: string;
  external?: boolean;
  tone?: AdminActionTone;
  size?: AdminActionSize;
  className?: string;
  children: ReactNode;
}) {
  const classes = `inline-flex items-center justify-center rounded-lg border border-transparent transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[var(--admin-primary,#003CBE)]/20 hover:-translate-y-[1px] ${SIZE_CLASSES[size]} ${TONE_CLASSES[tone]} ${className}`;

  return (
    <AdminTooltip content={tooltip}>
      {external ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={tooltip}
          className={classes}
        >
          {children}
        </a>
      ) : (
        <Link href={href} aria-label={tooltip} className={classes}>
          {children}
        </Link>
      )}
    </AdminTooltip>
  );
}

export function AdminActionGroup({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`inline-flex items-center gap-1 flex-shrink-0 ${className}`}>
      {children}
    </div>
  );
}

const ADMIN_VIEW_EVENT = "vchitra-admin-view-mode";

/**
 * SSR-safe persistent view mode preference ("grid" vs "list" table).
 * Uses useSyncExternalStore so localStorage state initializes without
 * triggering react-hooks/set-state-in-effect warnings.
 */
export function useAdminViewMode(
  storageKey: string,
  defaultMode: AdminViewMode = "list",
): [AdminViewMode, (next: AdminViewMode) => void] {
  const fullKey = `vchitra:admin:view:${storageKey}`;

  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (typeof window === "undefined") return () => {};
      const handleStorage = (e: StorageEvent) => {
        if (e.key === fullKey || e.key === null) onStoreChange();
      };
      const handleCustom = (e: Event) => {
        const custom = e as CustomEvent<string>;
        if (!custom.detail || custom.detail === fullKey) onStoreChange();
      };
      window.addEventListener("storage", handleStorage);
      window.addEventListener(ADMIN_VIEW_EVENT, handleCustom);
      return () => {
        window.removeEventListener("storage", handleStorage);
        window.removeEventListener(ADMIN_VIEW_EVENT, handleCustom);
      };
    },
    [fullKey],
  );

  const getSnapshot = useCallback((): AdminViewMode => {
    if (typeof window === "undefined") return defaultMode;
    try {
      const saved = window.localStorage.getItem(fullKey);
      if (saved === "grid" || saved === "list") return saved;
    } catch {
      // ignore storage access issues (e.g. private browsing)
    }
    return defaultMode;
  }, [defaultMode, fullKey]);

  const mode = useSyncExternalStore(subscribe, getSnapshot, () => defaultMode);

  const setMode = useCallback(
    (next: AdminViewMode) => {
      if (typeof window === "undefined") return;
      try {
        window.localStorage.setItem(fullKey, next);
      } catch {
        // ignore storage errors
      }
      window.dispatchEvent(new CustomEvent(ADMIN_VIEW_EVENT, { detail: fullKey }));
    },
    [fullKey],
  );

  return [mode, setMode];
}

export function AdminViewModeToggle({
  value,
  onChange,
  gridTooltip = "Grid view",
  listTooltip = "Table list view",
  className = "",
}: {
  value: AdminViewMode;
  onChange: (mode: AdminViewMode) => void;
  gridTooltip?: string;
  listTooltip?: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label="View mode"
      className={`inline-flex items-center gap-0.5 rounded-xl border border-[var(--admin-border-color,#E2E8F0)] bg-white p-1 shadow-[var(--admin-shadow-sm)] flex-shrink-0 ${className}`}
    >
      <AdminTooltip content={listTooltip}>
        <button
          type="button"
          onClick={() => onChange("list")}
          aria-pressed={value === "list"}
          aria-label={listTooltip}
          className={`inline-flex items-center justify-center w-8 h-8 rounded-lg transition-all duration-150 ${
            value === "list"
              ? "bg-[var(--admin-primary,#003CBE)] text-white shadow-sm"
              : "text-[var(--admin-muted-color,#64748B)] hover:text-[var(--admin-text-color,#0F172A)] hover:bg-[var(--admin-border-soft,#F1F5F9)]"
          }`}
        >
          <List size={15} />
        </button>
      </AdminTooltip>
      <AdminTooltip content={gridTooltip}>
        <button
          type="button"
          onClick={() => onChange("grid")}
          aria-pressed={value === "grid"}
          aria-label={gridTooltip}
          className={`inline-flex items-center justify-center w-8 h-8 rounded-lg transition-all duration-150 ${
            value === "grid"
              ? "bg-[var(--admin-primary,#003CBE)] text-white shadow-sm"
              : "text-[var(--admin-muted-color,#64748B)] hover:text-[var(--admin-text-color,#0F172A)] hover:bg-[var(--admin-border-soft,#F1F5F9)]"
          }`}
        >
          <LayoutGrid size={15} />
        </button>
      </AdminTooltip>
    </div>
  );
}

export function AdminStatusPill({
  active,
  activeLabel = "Active",
  inactiveLabel = "Hidden",
  activeTooltip,
  inactiveTooltip,
  busy = false,
  onClick,
  className = "",
}: {
  active: boolean;
  activeLabel?: string;
  inactiveLabel?: string;
  activeTooltip?: string;
  inactiveTooltip?: string;
  busy?: boolean;
  onClick?: () => void;
  className?: string;
}) {
  const label = active ? activeLabel : inactiveLabel;
  const tooltip = active
    ? activeTooltip ?? `${activeLabel} — click to change`
    : inactiveTooltip ?? `${inactiveLabel} — click to change`;

  const pillClasses = `inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[12px] font-medium transition-all duration-150 ${
    active
      ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
      : "bg-[var(--admin-border-soft,#F1F5F9)] text-[var(--admin-muted-color,#64748B)] hover:bg-gray-200 hover:text-[var(--admin-text-color,#0F172A)]"
  } ${className}`;

  if (!onClick) {
    return (
      <span
        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[12px] font-medium ${
          active
            ? "bg-emerald-50 text-emerald-700"
            : "bg-[var(--admin-border-soft,#F1F5F9)] text-[var(--admin-muted-color,#64748B)]"
        } ${className}`}
      >
        {label}
      </span>
    );
  }

  return (
    <AdminTooltip content={tooltip} disabledTrigger={busy}>
      <button
        type="button"
        disabled={busy}
        onClick={onClick}
        className={`${pillClasses} disabled:opacity-50 disabled:pointer-events-none`}
      >
        {label}
      </button>
    </AdminTooltip>
  );
}
