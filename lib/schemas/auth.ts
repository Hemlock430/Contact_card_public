import { z } from "zod";
import { emailField, MAX_NAME, optionalUrlField, requiredText } from "./common";

export const loginSchema = z.object({
  email: emailField,
  password: z.string().refine((v) => v.length > 0, "Password is required."),
});
export type LoginFormValues = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({
  email: emailField,
});
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;

// Client-side shape check only — the real password policy (length, upper,
// lower, number, symbol) is enforced server-side via lib/password-policy.ts
// so the two sides can never drift apart.
export const resetPasswordSchema = z
  .object({
    password: z.string().refine((v) => v.length > 0, "Password is required."),
    confirmPassword: z.string().refine((v) => v.length > 0, "Please confirm your password."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

export const twoFactorCodeSchema = z.object({
  token: z
    .string()
    .refine((v) => v.trim().length > 0, "Please enter your 6-digit authentication code or backup code.")
    .refine(
      (v) => /^[0-9A-Za-z-]{4,20}$/.test(v.trim()),
      "Enter a valid 6-digit code or backup code."
    ),
});
export type TwoFactorCodeValues = z.infer<typeof twoFactorCodeSchema>;

export const profileSchema = z.object({
  name: requiredText("Name", MAX_NAME),
  email: emailField,
  profileImage: optionalUrlField,
});
export type ProfileFormValues = z.infer<typeof profileSchema>;

export const lockoutSchema = z.object({
  password: z.string().refine((v) => v.length > 0, "Password is required."),
  confirmText: z
    .string()
    .refine((v): boolean => v === "LOCK MY ACCOUNT", "Please type LOCK MY ACCOUNT exactly to confirm."),
});
export type LockoutFormValues = z.infer<typeof lockoutSchema>;

export const changePasswordSchema = z
  .object({
    current: z.string().refine((v) => v.length > 0, "Current password is required."),
    next: z.string().refine((v) => v.length > 0, "New password is required."),
    confirm: z.string().refine((v) => v.length > 0, "Please confirm your new password."),
  })
  .refine((data) => data.next === data.confirm, {
    path: ["confirm"],
    message: "New passwords do not match.",
  })
  .refine((data) => !data.current || data.next !== data.current, {
    path: ["next"],
    message: "New password must be different from your current password.",
  });
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

export const enable2faVerifySchema = z.object({
  token: z
    .string()
    .refine((v) => /^\d{6}$/.test(v.trim()), "Enter the 6-digit code from your authenticator app."),
});
export type Enable2faVerifyValues = z.infer<typeof enable2faVerifySchema>;

export const disable2faSchema = z.object({
  password: z.string().refine((v) => v.length > 0, "Current password is required."),
  token: z
    .string()
    .refine((v) => v.trim().length > 0, "Authentication code or backup code is required."),
});
export type Disable2faValues = z.infer<typeof disable2faSchema>;
