"use client";

/**
 * Reusable in-app confirmation dialog + hook.
 *
 * Replaces native `window.confirm()` calls throughout the admin with a styled
 * modal that matches the existing admin design system. Native confirms render
 * with the browser's default chrome (e.g. "localhost:3000 says…"), which is
 * visually inconsistent with the rest of the admin UI and breaks immersion.
 *
 * Usage:
 *   const { confirm, ConfirmDialog } = useConfirm();
 *
 *   const handleDelete = async (id: string) => {
 *     const ok = await confirm({
 *       title: "Delete skill",
 *       message: "Are you sure?",
 *       confirmText: "Delete",
 *       variant: "danger",
 *     });
 *     if (!ok) return;
 *     // proceed with delete
 *   };
 *
 *   return (
 *     <>
 *       <button onClick={() => handleDelete(id)}>Delete</button>
 *       {ConfirmDialog}
 *     </>
 *   );
 *
 * The hook returns a promise that resolves to `true` (user clicked confirm)
 * or `false` (user clicked cancel, pressed Escape, or clicked the backdrop).
 */

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Info, X } from "lucide-react";

export type ConfirmVariant = "danger" | "primary" | "warning";

export type ConfirmOptions = {
  /** Modal title. Defaults to "Confirm action". */
  title?: string;
  /** Main body text. Required — what is the user confirming? */
  message: string;
  /** Confirm button label. Defaults to "Confirm". */
  confirmText?: string;
  /** Cancel button label. Defaults to "Cancel". */
  cancelText?: string;
  /** Visual style of the confirm button + icon. Defaults to "danger". */
  variant?: ConfirmVariant;
};

const VARIANT_STYLES: Record<
  ConfirmVariant,
  { iconBg: string; iconColor: string; btnBg: string; btnHover: string }
> = {
  danger: {
    iconBg: "bg-red-50",
    iconColor: "text-red-500",
    btnBg: "bg-red-500",
    btnHover: "hover:bg-red-600",
  },
  primary: {
    iconBg: "bg-[var(--admin-primary,#003CBE)]/10",
    iconColor: "text-[var(--admin-primary,#003CBE)]",
    btnBg: "bg-[var(--admin-primary,#003CBE)]",
    btnHover: "hover:opacity-90",
  },
  warning: {
    iconBg: "bg-amber-50",
    iconColor: "text-amber-500",
    btnBg: "bg-amber-500",
    btnHover: "hover:bg-amber-600",
  },
};

type ConfirmState = {
  open: boolean;
  options: ConfirmOptions;
  resolve?: (value: boolean) => void;
};

const CLOSED_STATE: ConfirmState = {
  open: false,
  options: { message: "" },
};

export function useConfirm() {
  const [state, setState] = useState<ConfirmState>(CLOSED_STATE);

  const confirm = useCallback((options: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      // If a dialog is somehow already open, reject the previous promise first
      // so the caller doesn't hang. This should never happen in practice
      // because the dialog blocks further interaction.
      setState((prev) => {
        prev.resolve?.(false);
        return { open: true, options, resolve };
      });
    });
  }, []);

  const close = useCallback((result: boolean) => {
    setState((prev) => {
      prev.resolve?.(result);
      return CLOSED_STATE;
    });
  }, []);

  // Close on Escape key — matches native confirm behavior where Esc = Cancel
  useEffect(() => {
    if (!state.open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close(false);
      }
    };
    // Use capture so we get the event before any other handlers
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [state.open, close]);

  const variant: ConfirmVariant = state.options.variant ?? "danger";
  const styles = VARIANT_STYLES[variant];

  const ConfirmDialog = state.open ? (
    <div
      className="fixed inset-0 z-[100] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
      // UX FIX: removed onClick={close} — clicking outside the dialog
      // card should NOT dismiss it (matches AdminModal's behavior). Only
      // the explicit Cancel / × buttons close it. This prevents accidental
      // data loss when the user is mid-confirm and accidentally clicks the
      // backdrop while reaching for the keyboard.
    >
      <div
        className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden animate-[fadeIn_0.15s_ease-out]"
        role="alertdialog"
        aria-modal="true"
      >
        <div className="p-6">
          <div className="flex items-start gap-3">
            <div
              className={`shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${styles.iconBg} ${styles.iconColor}`}
            >
              {variant === "warning" ? (
                <Info size={18} />
              ) : (
                <AlertTriangle size={18} />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="text-base font-semibold text-[var(--admin-text-color,#0F172A)]">
                {state.options.title ?? "Confirm action"}
              </h3>
              <p className="text-[15px] text-[var(--admin-muted-color,#64748B)] mt-1.5 leading-relaxed whitespace-pre-line">
                {state.options.message}
              </p>
            </div>
            <button
              onClick={() => close(false)}
              className="shrink-0 p-1 rounded-lg hover:bg-[var(--admin-border-soft,#F1F5F9)] text-[var(--admin-muted-color,#64748B)] hover:text-[var(--admin-text-color,#0F172A)] transition-colors"
              aria-label="Close"
            >
              <X size={16} />
            </button>
          </div>
        </div>
        <div className="flex justify-end gap-2 px-6 py-4 bg-[var(--admin-border-soft,#F1F5F9)]/50 border-t border-gray-100">
          <button
            onClick={() => close(false)}
            className="px-4 py-2 text-[15px] font-medium rounded-lg text-[var(--admin-text-color,#0F172A)] hover:bg-[var(--admin-border-soft,#F1F5F9)] transition-colors"
          >
            {state.options.cancelText ?? "Cancel"}
          </button>
          <button
            onClick={() => close(true)}
            className={`px-4 py-2 text-[15px] font-medium rounded-lg text-white transition-colors ${styles.btnBg} ${styles.btnHover}`}
          >
            {state.options.confirmText ?? "Confirm"}
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return { confirm, ConfirmDialog };
}
