"use client";

import { forwardRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";

type PasswordInputProps = {
  label?: string;
  error?: string;
  value?: string;
  onChange?: React.ChangeEventHandler<HTMLInputElement>;
  onBlur?: React.FocusEventHandler<HTMLInputElement>;
  placeholder?: string;
  className?: string;
  /**
   * Whether to render the eye toggle button at all. Defaults to `true`.
   * Set to `false` to completely hide the toggle (no icon shown).
   */
  showToggle?: boolean;
  /**
   * Whether the user is actually allowed to reveal the password via the eye toggle.
   * Defaults to `true`.
   *
   * - `true`  → eye icon is rendered AND clickable; clicking toggles visibility.
   * - `false` → eye icon is rendered (for visual consistency across all password
   *             fields) but is DISABLED — the password stays masked and cannot
   *             be revealed. Use this for "Current Password" fields on
   *             change-password forms where revealing should never be allowed.
   */
  revealable?: boolean;
  /**
   * Pass-through for the native `autoComplete` attribute.
   *
   * For "Current Password" fields, set this to `"new-password"` (counter-intuitive
   * but it's the only value Chrome reliably respects — `"off"` is ignored) AND
   * also pass a non-standard `name` (see below) so the browser doesn't recognise
   * the field as a password field it can autofill.
   *
   * For "New Password" fields, set this to `"new-password"`.
   * For login forms, leave it as the default `"current-password"`.
   */
  autoComplete?: string;
  /**
   * Pass-through for the native `name` attribute.
   *
   * For password fields where you want to DEFEAT browser autofill, use a
   * non-standard name like `name="current-pw-xyz789"`. Chrome matches the
   * `name` attribute against its saved-passwords database — using a random
   * name means it won't find a match and won't autofill.
   */
  name?: string;
  id?: string;
};

export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(function PasswordInput(
  {
    label,
    error,
    value,
    onChange,
    onBlur,
    placeholder,
    className = "",
    showToggle = true,
    revealable = true,
    autoComplete = "current-password",
    name,
    id,
  },
  ref
) {
  const [visible, setVisible] = useState(false);

  // When not revealable, the password is ALWAYS masked — the eye icon is shown
  // for visual consistency but cannot be clicked.
  const effectiveVisible = revealable ? visible : false;

  return (
    <div>
      {label && (
        <label
          htmlFor={id}
          className="block text-[14px] font-medium text-[var(--admin-text-color,#0F172A)] mb-1.5"
        >
          {label}
        </label>
      )}
      <div className="relative">
        <input
          ref={ref}
          id={id}
          name={name}
          type={effectiveVisible ? "text" : "password"}
          {...(value !== undefined ? { value } : {})}
          onChange={onChange}
          onBlur={onBlur}
          placeholder={placeholder}
          autoComplete={autoComplete}
          data-lpignore="true"
          data-1p-ignore="true"
          aria-invalid={error ? true : undefined}
          style={{ WebkitAppearance: "none", MozAppearance: "none" }}
          className={`w-full ${showToggle ? "pr-10" : "pr-3.5"} py-[9px] px-3.5 rounded-lg border text-[14px] text-[var(--admin-text-color,#0F172A)] placeholder-[var(--admin-muted-soft,#94A3B8)] transition-colors focus:outline-none focus:ring-2 ${
            error
              ? "border-[var(--admin-danger,#EF4444)] bg-red-50/20 focus:ring-red-500/15 focus:border-[var(--admin-danger,#EF4444)]"
              : "border-[var(--admin-border-color,#E2E8F0)] bg-white focus:ring-[var(--admin-primary,#003CBE)]/12 focus:border-[var(--admin-primary,#003CBE)]/40"
          } ${className}`}
        />
        {showToggle && (
          <button
            type="button"
            onClick={revealable ? () => setVisible(!visible) : undefined}
            disabled={!revealable}
            tabIndex={-1}
            aria-label={
              revealable
                ? visible
                  ? "Hide password"
                  : "Show password"
                : "Password reveal is disabled for this field"
            }
            aria-disabled={!revealable}
            title={
              revealable
                ? visible
                  ? "Hide password"
                  : "Show password"
                : "Reveal disabled — current password cannot be shown"
            }
            className={`absolute right-3 top-1/2 -translate-y-1/2 transition-colors ${
              revealable
                ? "text-[var(--admin-muted-color,#64748B)] hover:text-[var(--admin-text-color,#0F172A)] cursor-pointer"
                : "text-[var(--admin-muted-color,#64748B)]/40 cursor-not-allowed"
            }`}
          >
            {/* When locked (not revealable), always show the Eye icon greyed out
                to signal that the field cannot be revealed. The icon is still
                an eye (for visual consistency) but is non-interactive. */}
            {!revealable ? (
              <Eye size={16} />
            ) : visible ? (
              <EyeOff size={16} />
            ) : (
              <Eye size={16} />
            )}
          </button>
        )}
      </div>
      {error && <p role="alert" className="mt-1.5 text-[12px] font-medium text-[var(--admin-danger,#EF4444)] leading-relaxed">{error}</p>}
    </div>
  );
});
