import type { FieldPath, FieldValues, UseFormSetError } from "react-hook-form";

export type ServerValidationErrorItem = {
  name?: string;
  path?: string;
  field?: string;
  message?: string;
  msg?: string;
};

export type ServerErrorPayload = {
  ok?: boolean;
  error?: string;
  message?: string;
  field?: string;
  errors?: ServerValidationErrorItem[];
};

/**
 * Binds backend validation errors onto exact React Hook Form inputs.
 * Supports:
 *   1. Multi-error envelope: { errors: [{ name, message }] }
 *   2. Single-field envelope: { field: "email", error: "..." }
 *   3. Fallback root error: setError("root.serverError", { message })
 * Returns the first field name that received an error (for tab-switching) + summary message.
 */
export function applyServerErrors<T extends FieldValues>(
  data: ServerErrorPayload | null | undefined,
  setError: UseFormSetError<T>,
  validFields?: readonly string[],
  fallbackMessage = "Something went wrong. Please try again."
): { firstField: string | null; summary: string } {
  let firstField: string | null = null;
  let summary = data?.error || data?.message || fallbackMessage;

  const canBind = (field: string) => !validFields || validFields.includes(field);

  if (Array.isArray(data?.errors) && data.errors.length > 0) {
    for (const item of data.errors) {
      const f = item.name || item.path || item.field;
      const msg = item.message || item.msg || "Invalid value";
      if (f && canBind(f)) {
        setError(f as FieldPath<T>, { type: "server", message: msg });
        if (!firstField) {
          firstField = f;
          summary = msg;
        }
      }
    }
    if (firstField) return { firstField, summary };
  }

  if (data?.field && canBind(data.field)) {
    setError(data.field as FieldPath<T>, { type: "server", message: summary });
    return { firstField: data.field, summary };
  }

  setError("root.serverError" as FieldPath<T>, { type: "server", message: summary });
  return { firstField: null, summary };
}

/**
 * Switches to the tab containing the first invalid field when submitting a multi-tab form.
 */
export function switchTabForField<Tab extends string>(
  field: string | null,
  fieldToTabMap: Record<string, Tab>,
  setTab: (tab: Tab) => void
): Tab | null {
  if (!field) return null;
  const direct = fieldToTabMap[field];
  if (direct) {
    setTab(direct);
    return direct;
  }
  // Support dotted/array paths like `items.0.label` → match prefix `items`
  const rootKey = field.split(".")[0];
  const mapped = fieldToTabMap[rootKey];
  if (mapped) {
    setTab(mapped);
    return mapped;
  }
  return null;
}
