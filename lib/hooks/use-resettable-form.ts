"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import {
  useForm,
  type DefaultValues,
  type FieldErrors,
  type FieldValues,
  type UseFormProps,
  type UseFormReturn,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { ZodType } from "zod";

export interface UseResettableFormOptions<T extends FieldValues>
  extends Omit<UseFormProps<T>, "resolver" | "defaultValues"> {
  /** Zod schema validating form input values (kept identical input/output types for RHF).
   *  Zod v4 signature: ZodType<Output, Input> — schemas here have no coercion/defaults,
   *  so input and output types are the same T. */
  schema: ZodType<T, T>;
  /** Fresh default values restored on mount, resetKey change, route navigation, or bfcache restore. */
  defaultValues: DefaultValues<T>;
  /** Changes to this key (e.g. modal open state, record id, slug, stage) trigger a clean reset. */
  resetKey?: string | number | boolean;
  /** Optional callback to reset auxiliary non-RHF state (e.g. file inputs, status/feedback banners). */
  onResetAuxiliary?: () => void;
  /** Reset automatically when the active route changes, component unmounts, or bfcache restores. Default: true. */
  resetOnNavigation?: boolean;
}

/**
 * Shared form hook built on React Hook Form + Zod resolver with guaranteed clean-slate
 * state and error reset across modal close/reopen, route changes, unmount, and browser bfcache.
 */
export function useResettableForm<T extends FieldValues>({
  schema,
  defaultValues,
  resetKey,
  onResetAuxiliary,
  resetOnNavigation = true,
  mode = "onSubmit",
  reValidateMode = "onChange",
  shouldFocusError = true,
  ...rest
}: UseResettableFormOptions<T>): UseFormReturn<T> {
  const pathname = usePathname();
  const defaultsRef = useRef(defaultValues);
  const onResetAuxRef = useRef(onResetAuxiliary);

  useEffect(() => {
    defaultsRef.current = defaultValues;
    onResetAuxRef.current = onResetAuxiliary;
  });

  const form = useForm<T>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- zodResolver's generic input/output widening doesn't fit RHF's resolver slot when the schema is non-transforming; runtime behavior is identical.
    resolver: zodResolver(schema as any),
    defaultValues,
    mode,
    reValidateMode,
    shouldFocusError,
    ...rest,
  });

  const { reset, clearErrors } = form;

  const resetClean = () => {
    reset(defaultsRef.current, {
      keepErrors: false,
      keepDirty: false,
      keepTouched: false,
      keepSubmitCount: false,
      keepIsSubmitted: false,
      keepIsValid: false,
    });
    clearErrors();
    onResetAuxRef.current?.();
  };

  // Reset cleanly when resetKey changes (skipping initial mount)
  const firstRunRef = useRef(true);
  useEffect(() => {
    if (firstRunRef.current) {
      firstRunRef.current = false;
      return;
    }
    resetClean();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey]);

  // Reset on pathname change, unmount, and browser back/forward cache transitions
  useEffect(() => {
    if (!resetOnNavigation) return;

    const handlePageShow = (e: PageTransitionEvent) => {
      if (e.persisted) resetClean();
    };
    const handlePageHide = () => {
      resetClean();
    };

    window.addEventListener("pageshow", handlePageShow);
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      window.removeEventListener("pageshow", handlePageShow);
      window.removeEventListener("pagehide", handlePageHide);
      resetClean();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, resetOnNavigation]);

  return form;
}

/**
 * Recursively finds the dot-path key of the first field error inside RHF's errors object.
 * Useful for automatically switching tabs in multi-tab forms when validation fails.
 */
type ErrorRecord = Record<string, unknown>;

export function getFirstErrorKey(errors: FieldErrors<FieldValues>, prefix = ""): string | null {
  if (!errors || typeof errors !== "object") return null;
  for (const key of Object.keys(errors)) {
    const val = (errors as ErrorRecord)[key];
    if (!val) continue;
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof val === "object" && !Array.isArray(val)) {
      const node = val as ErrorRecord;
      if (typeof node.message === "string" || typeof node.type === "string") {
        return path;
      }
      const nested = getFirstErrorKey(node as FieldErrors<FieldValues>, path);
      if (nested) return nested;
    } else if (Array.isArray(val)) {
      for (let i = 0; i < val.length; i++) {
        if (val[i]) {
          const nested = getFirstErrorKey(val[i] as FieldErrors<FieldValues>, `${path}.${i}`);
          if (nested) return nested;
        }
      }
    }
  }
  return null;
}
