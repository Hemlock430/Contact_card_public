"use client";

import { Check, CircleAlert, ShieldCheck, X } from "lucide-react";
import { evaluatePasswordRules } from "@/lib/password-policy";

type StrengthTier = {
  label: string;
  barColor: string;
  badgeClass: string;
  textColor: string;
};

function getStrengthTier(passedCount: number, length: number): StrengthTier {
  if (passedCount <= 1) {
    return {
      label: "Very weak",
      barColor: "bg-red-500",
      badgeClass: "bg-red-50 text-red-700 border-red-200/80",
      textColor: "text-red-600",
    };
  }
  if (passedCount === 2) {
    return {
      label: "Weak",
      barColor: "bg-orange-500",
      badgeClass: "bg-orange-50 text-orange-700 border-orange-200/80",
      textColor: "text-orange-600",
    };
  }
  if (passedCount === 3) {
    return {
      label: "Fair",
      barColor: "bg-amber-500",
      badgeClass: "bg-amber-50 text-amber-700 border-amber-200/80",
      textColor: "text-amber-700",
    };
  }
  if (passedCount === 4) {
    return {
      label: "Good",
      barColor: "bg-sky-500",
      badgeClass: "bg-sky-50 text-sky-700 border-sky-200/80",
      textColor: "text-sky-700",
    };
  }
  if (length >= 12) {
    return {
      label: "Very strong",
      barColor: "bg-emerald-600",
      badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
      textColor: "text-emerald-700",
    };
  }
  return {
    label: "Strong",
    barColor: "bg-emerald-500",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
    textColor: "text-emerald-700",
  };
}

interface PasswordStrengthMeterProps {
  password: string;
  /** Whether to expand the full strength meter card even while password is empty (e.g. focused or submitted). */
  expanded?: boolean;
  /** Highlights unmet rules in danger red after a failed submission attempt. */
  showErrors?: boolean;
  /** Optional check to warn live if the new password matches the current password. */
  sameAsCurrent?: boolean;
}

export function PasswordStrengthMeter({
  password,
  expanded = false,
  showErrors = false,
  sameAsCurrent = false,
}: PasswordStrengthMeterProps) {
  const rules = evaluatePasswordRules(password);
  const totalRules = rules.length;
  const passedCount = rules.filter((r) => r.passed).length;
  const missingRules = rules.filter((r) => !r.passed);
  const hasInput = password.length > 0;
  const allMet = missingRules.length === 0;
  const percent = hasInput ? Math.round((passedCount / totalRules) * 100) : 0;
  const tier = getStrengthTier(passedCount, password.length);

  // Compact resting state before focus/typing/submit keeps the form uncluttered
  if (!hasInput && !expanded && !showErrors) {
    return (
      <p className="mt-2 text-[12px] text-[var(--admin-muted-color,#64748B)] leading-relaxed">
        Must include <span className="font-medium text-[var(--admin-text-color,#0F172A)]">8+ characters</span>,{" "}
        uppercase, lowercase, number, and symbol.
      </p>
    );
  }

  return (
    <div
      className={`mt-2.5 rounded-xl border p-3.5 transition-all duration-200 ${
        showErrors && (!allMet || sameAsCurrent)
          ? "border-red-200 bg-red-50/30"
          : allMet && !sameAsCurrent
          ? "border-emerald-200/90 bg-emerald-50/30"
          : "border-[var(--admin-border-color,#E2E8F0)] bg-[var(--admin-border-soft,#F8FAFC)]/75"
      }`}
    >
      {/* Header row: Strength label + score badge */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5">
          <span className="text-[12px] font-medium text-[var(--admin-muted-color,#64748B)]">
            Password strength
          </span>
          {hasInput ? (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border transition-colors ${tier.badgeClass}`}
            >
              {allMet && <ShieldCheck size={11} />}
              {tier.label}
            </span>
          ) : (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border border-[var(--admin-border-color,#E2E8F0)] bg-white text-[var(--admin-muted-color,#64748B)]">
              Not entered
            </span>
          )}
        </div>
        <span className="text-[12px] font-semibold tabular-nums text-[var(--admin-muted-color,#64748B)]">
          {passedCount}/{totalRules}
        </span>
      </div>

      {/* Segmented 5-step progress bar */}
      <div
        role="progressbar"
        aria-label="Password strength"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={hasInput ? `${tier.label} (${passedCount} of ${totalRules} requirements met)` : "No password entered"}
        className="grid grid-cols-5 gap-1.5"
      >
        {rules.map((rule, idx) => {
          const filled = hasInput && idx < passedCount;
          return (
            <div
              key={rule.id}
              className="h-2 rounded-full bg-[var(--admin-border-color,#E2E8F0)] overflow-hidden"
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ease-out ${
                  filled ? tier.barColor : "bg-transparent"
                }`}
                style={{ width: filled ? "100%" : "0%" }}
              />
            </div>
          );
        })}
      </div>

      {/* Explicit missing-parts banner OR all-met confirmation */}
      <div className="mt-2.5" aria-live="polite">
        {sameAsCurrent && hasInput ? (
          <div className="flex items-start gap-1.5 text-[12px] font-medium text-[var(--admin-danger,#EF4444)]">
            <CircleAlert size={14} className="shrink-0 mt-0.5" />
            <span>New password must be different from your current password.</span>
          </div>
        ) : allMet ? (
          <div className="flex items-center gap-1.5 text-[12px] font-medium text-emerald-700">
            <ShieldCheck size={14} className="shrink-0 text-emerald-600" />
            <span>
              All requirements met
              {password.length < 12 ? " — add a few more characters for extra strength." : " — great strong password!"}
            </span>
          </div>
        ) : (
          <div
            className={`flex items-start gap-1.5 text-[12px] leading-relaxed ${
              showErrors
                ? "text-[var(--admin-danger,#EF4444)] font-medium"
                : "text-[var(--admin-text-color,#334155)]"
            }`}
          >
            <CircleAlert
              size={14}
              className={`shrink-0 mt-0.5 ${
                showErrors
                  ? "text-[var(--admin-danger,#EF4444)]"
                  : hasInput
                  ? tier.textColor
                  : "text-[var(--admin-muted-color,#64748B)]"
              }`}
            />
            <span>
              <strong className="font-semibold">Missing:</strong>{" "}
              {missingRules.map((r) => r.shortLabel).join(", ")}
            </span>
          </div>
        )}
      </div>

      {/* Interactive requirement pills */}
      <ul
        aria-label="Password requirements"
        className="mt-2.5 pt-2.5 border-t border-[var(--admin-border-color,#E2E8F0)]/70 flex flex-wrap gap-1.5"
      >
        {rules.map((rule) => {
          const isMissingError = !rule.passed && showErrors;
          const isMissingTyping = !rule.passed && hasInput && !showErrors;
          return (
            <li
              key={rule.id}
              title={rule.label}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] font-medium border transition-all duration-200 ${
                rule.passed
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : isMissingError
                  ? "bg-red-50 text-red-700 border-red-200"
                  : isMissingTyping
                  ? "bg-white text-[var(--admin-text-color,#334155)] border-amber-200/90"
                  : "bg-white text-[var(--admin-muted-color,#64748B)] border-[var(--admin-border-color,#E2E8F0)]"
              }`}
            >
              {rule.passed ? (
                <Check size={11} strokeWidth={3} className="text-emerald-600 shrink-0" />
              ) : isMissingError ? (
                <X size={11} strokeWidth={2.5} className="text-red-500 shrink-0" />
              ) : (
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                    isMissingTyping ? "bg-amber-400" : "bg-slate-300"
                  }`}
                />
              )}
              <span>{rule.shortLabel}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
