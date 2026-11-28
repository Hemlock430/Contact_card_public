export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 200;

export const PASSWORD_UPPERCASE_RE = /[A-Z]/;
export const PASSWORD_LOWERCASE_RE = /[a-z]/;
export const PASSWORD_NUMBER_RE = /[0-9]/;
export const PASSWORD_SYMBOL_RE = /[^A-Za-z0-9\s]/;

export interface PasswordRuleDefinition {
  id: "minLength" | "uppercase" | "lowercase" | "number" | "symbol";
  label: string;
  shortLabel: string;
  missingText: string;
  test: (value: string) => boolean;
}

export const PASSWORD_RULES: readonly PasswordRuleDefinition[] = [
  {
    id: "minLength",
    label: `At least ${PASSWORD_MIN_LENGTH} characters`,
    shortLabel: `${PASSWORD_MIN_LENGTH}+ chars`,
    missingText: `at least ${PASSWORD_MIN_LENGTH} characters`,
    test: (v) => v.length >= PASSWORD_MIN_LENGTH,
  },
  {
    id: "uppercase",
    label: "At least 1 uppercase letter (A-Z)",
    shortLabel: "1 uppercase",
    missingText: "at least 1 uppercase letter (A-Z)",
    test: (v) => PASSWORD_UPPERCASE_RE.test(v),
  },
  {
    id: "lowercase",
    label: "At least 1 lowercase letter (a-z)",
    shortLabel: "1 lowercase",
    missingText: "at least 1 lowercase letter (a-z)",
    test: (v) => PASSWORD_LOWERCASE_RE.test(v),
  },
  {
    id: "number",
    label: "At least 1 number (0-9)",
    shortLabel: "1 number",
    missingText: "at least 1 number (0-9)",
    test: (v) => PASSWORD_NUMBER_RE.test(v),
  },
  {
    id: "symbol",
    label: "At least 1 symbol (e.g. !@#$%^&*)",
    shortLabel: "1 symbol",
    missingText: "at least 1 symbol (e.g. !@#$%^&*)",
    test: (v) => PASSWORD_SYMBOL_RE.test(v),
  },
] as const;

export interface PasswordRuleEvaluation {
  id: PasswordRuleDefinition["id"];
  label: string;
  shortLabel: string;
  passed: boolean;
}

/** Evaluates all password complexity rules for live UI checklists. */
export function evaluatePasswordRules(password: string): PasswordRuleEvaluation[] {
  return PASSWORD_RULES.map((rule) => ({
    id: rule.id,
    label: rule.label,
    shortLabel: rule.shortLabel,
    passed: rule.test(password),
  }));
}

/**
 * Validates a password against the shared strong-password policy:
 * - 8 to 200 characters
 * - At least 1 uppercase letter (A-Z)
 * - At least 1 lowercase letter (a-z)
 * - At least 1 number (0-9)
 * - At least 1 non-whitespace symbol (e.g. !@#$%^&*)
 *
 * Returns a human-readable validation error string, or `null` if valid.
 */
export function getPasswordValidationError(
  password: unknown,
  fieldLabel = "Password"
): string | null {
  if (typeof password !== "string" || password.length === 0) {
    return `${fieldLabel} is required.`;
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return `${fieldLabel} must be at most ${PASSWORD_MAX_LENGTH} characters.`;
  }

  const missing = PASSWORD_RULES.filter((rule) => !rule.test(password)).map(
    (rule) => rule.missingText
  );

  if (missing.length === 0) return null;
  if (missing.length === 1) {
    return `${fieldLabel} must contain ${missing[0]}.`;
  }
  return `${fieldLabel} must contain ${missing.slice(0, -1).join(", ")} and ${missing[missing.length - 1]}.`;
}

export function isStrongPassword(password: unknown): boolean {
  return getPasswordValidationError(password) === null;
}
