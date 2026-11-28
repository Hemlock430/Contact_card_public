import { z } from "zod";
import { EMAIL_RE, MAX_NAME, MAX_EMAIL, MAX_PHONE } from "@/lib/validation";

export { MAX_NAME, MAX_EMAIL, MAX_PHONE };

export const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

export function isValidUrlOrPath(val: string): boolean {
  const v = val.trim();
  if (!v) return true;
  if (v.startsWith("/")) return true;
  try {
    const u = new URL(v);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export const requiredText = (label: string, max = 200) =>
  z
    .string()
    .refine((v) => v.trim().length > 0, `${label} is required.`)
    .refine((v) => v.trim().length <= max, `${label} must be at most ${max} characters.`);

export const optionalText = (label: string, max = 5000) =>
  z
    .string()
    .refine((v) => v.trim().length <= max, `${label} must be at most ${max} characters.`);

export const emailField = z
  .string()
  .refine((v) => v.trim().length > 0, "Email address is required.")
  .refine((v) => v.trim().length <= MAX_EMAIL, `Email must be at most ${MAX_EMAIL} characters.`)
  .refine((v) => EMAIL_RE.test(v.trim()), "Please enter a valid email address.");

export const optionalUrlField = z
  .string()
  .refine(
    (v) => isValidUrlOrPath(v),
    "Please enter a valid URL (https://...) or site path (/...)."
  );

export const optionalHexColorField = (label = "Color") =>
  z
    .string()
    .refine((v) => !v.trim() || HEX_COLOR_RE.test(v.trim()), `${label} must be a hex color like #c08ab4.`);
