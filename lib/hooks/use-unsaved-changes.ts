"use client";

import { useEffect } from "react";
import type { ConfirmOptions } from "@/components/admin/ConfirmDialog";

export type AdminConfirmFn = (opts: ConfirmOptions) => Promise<boolean>;

/**
 * Attaches a native browser `beforeunload` confirmation prompt whenever `isDirty` is true.
 * Protects against accidentally closing or refreshing the tab with unsaved edits.
 */
export function useUnsavedChanges(isDirty: boolean) {
  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);
}

/**
 * Prompts the user before discarding unsaved form changes (e.g. closing a dirty modal
 * or switching away from an unpersisted settings tab). Returns `true` if clean or confirmed.
 */
export async function confirmDiscardIfDirty(
  isDirty: boolean,
  confirm: AdminConfirmFn,
  subject = "these changes",
): Promise<boolean> {
  if (!isDirty) return true;
  return confirm({
    title: "Discard unsaved changes?",
    message: `You have unsaved edits to ${subject}. Leaving now will discard them.`,
    confirmText: "Discard changes",
    cancelText: "Keep editing",
    variant: "warning",
  });
}
