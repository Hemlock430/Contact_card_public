import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiAdmin, apiSuperAdmin } from "@/lib/api-auth";
import { hashPassword, revokeUserSessions, verifyPassword } from "@/lib/auth";
import { getPasswordValidationError } from "@/lib/password-policy";
import { EMAIL_RE } from "@/lib/validation";
import { readJsonObject, INVALID_JSON_BODY } from "@/lib/api-body";

/**
 * Count how many active SUPER_ADMIN accounts currently exist.
 * Used by both PUT (deactivate) and DELETE to prevent the last
 * super-admin from being locked out (no one left to manage the site).
 */
async function countActiveSuperAdmins(excludeId?: string): Promise<number> {
  return db.adminUser.count({
    where: {
      role: "SUPER_ADMIN",
      active: true,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
  });
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await apiAdmin(req);
  if (error) return error;
  try {
    const { id } = await params;
    const body = await readJsonObject(req);
    if (!body) {
      return NextResponse.json(INVALID_JSON_BODY, { status: 400 });
    }
    const isSelf = user!.id === id;
    const isSuperAdmin = user!.role === "SUPER_ADMIN";

    // Only SUPER_ADMIN can edit other users or modify role/active/2FA reset flags.
    // Any authenticated admin may update their own profile (name, email,
    // profileImage, and password with currentPassword verification).
    if (
      !isSuperAdmin &&
      (!isSelf ||
        body.role !== undefined ||
        body.active !== undefined ||
        body.resetTwoFactor !== undefined)
    ) {
      return NextResponse.json(
        { ok: false, error: "Forbidden — Super Admin only" },
        { status: 403 }
      );
    }

    const updateData: Record<string, unknown> = {};
    if (body.name !== undefined) {
      const trimmedName = typeof body.name === "string" ? body.name.trim() : "";
      if (!trimmedName) {
        const msg = "Name is required.";
        return NextResponse.json(
          { ok: false, error: msg, field: "name", errors: [{ name: "name", message: msg }] },
          { status: 422 }
        );
      }
      updateData.name = trimmedName;
    }
    if (body.email !== undefined) {
      const trimmedEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
      if (!trimmedEmail || !EMAIL_RE.test(trimmedEmail)) {
        const msg = "Please enter a valid email address.";
        return NextResponse.json(
          { ok: false, error: msg, field: "email", errors: [{ name: "email", message: msg }] },
          { status: 422 }
        );
      }
      updateData.email = trimmedEmail;
    }
    if (body.active !== undefined) {
      if (typeof body.active !== "boolean") {
        return NextResponse.json({ ok: false, error: "Invalid value for active." }, { status: 400 });
      }
      updateData.active = body.active;
    }
    if (body.profileImage !== undefined) {
      const trimmed = typeof body.profileImage === "string" ? body.profileImage.trim() : "";
      updateData.profileImage = trimmed || null;
    }
    const wantsPasswordChange =
      body.password !== undefined && body.password !== null && body.password !== "";
    if (wantsPasswordChange) {
      // SECURITY: A password change requires either:
      //   (a) the actor's own currentPassword verified (self-service change), OR
      //   (b) the actor is a different SUPER_ADMIN resetting another user's password.
      // Without this guard, any SUPER_ADMIN session could change ANOTHER admin's
      // password without verification — silently hijacking the account.
      if (isSelf) {
        if (!body.currentPassword) {
          const msg = "Current password is required to change your own password.";
          return NextResponse.json(
            { ok: false, error: msg, field: "currentPassword", errors: [{ name: "currentPassword", message: msg }] },
            { status: 400 }
          );
        }
        if (typeof body.currentPassword !== "string") {
          const msg = "Current password must be a string.";
          return NextResponse.json(
            { ok: false, error: msg, field: "currentPassword", errors: [{ name: "currentPassword", message: msg }] },
            { status: 400 }
          );
        }
        const existingUser = await db.adminUser.findUnique({ where: { id } });
        if (!existingUser) {
          return NextResponse.json({ ok: false, error: "User not found" }, { status: 404 });
        }
        const valid = await verifyPassword(body.currentPassword, existingUser.passwordHash);
        if (!valid) {
          const msg = "Current password is incorrect";
          return NextResponse.json(
            { ok: false, error: msg, field: "currentPassword", errors: [{ name: "currentPassword", message: msg }] },
            { status: 400 }
          );
        }
      }
      // Enforce shared strong password policy (min 8 chars, 1 uppercase,
      // 1 lowercase, 1 number, 1 symbol, max 200 chars).
      const pwError = getPasswordValidationError(
        body.password,
        isSelf ? "New password" : "Password"
      );
      if (pwError) {
        return NextResponse.json(
          { ok: false, error: pwError, field: "password", errors: [{ name: "password", message: pwError }] },
          { status: 422 }
        );
      }
      // Validated as a non-empty string by the policy check above.
      const newPassword = body.password as string;
      if (body.confirmPassword !== undefined && newPassword !== body.confirmPassword) {
        const msg = "Passwords do not match.";
        return NextResponse.json(
          { ok: false, error: msg, field: "confirmPassword", errors: [{ name: "confirmPassword", message: msg }] },
          { status: 422 }
        );
      }
      if (isSelf && newPassword === body.currentPassword) {
        const msg = "New password must be different from your current password.";
        return NextResponse.json(
          { ok: false, error: msg, field: "password", errors: [{ name: "password", message: msg }] },
          { status: 422 }
        );
      }
      updateData.passwordHash = await hashPassword(newPassword);
      // (QA C1): Clear mustChangePassword after a legitimate
      // password change. Previously this flag was NEVER cleared by the
      // API — only the offline reset-admin-password.ts script cleared
      // it. This left every seeded admin stuck with the flag set to
      // true forever (client kept redirecting them to a change-pwd
      // page) while the server never actually enforced it (C1).
      // Now we clear it on every successful password change.
      updateData.mustChangePassword = false;
    }

    // ── Block self-disable & deactivating the last active SUPER_ADMIN ──
    if (body.active === false) {
      if (isSelf) {
        return NextResponse.json(
          {
            ok: false,
            error: "You cannot disable your own active account from User Management. Use My Profile → Lock account if intended.",
          },
          { status: 400 }
        );
      }
      const target = await db.adminUser.findUnique({ where: { id }, select: { role: true, active: true } });
      if (target?.role === "SUPER_ADMIN" && target.active) {
        const remaining = await countActiveSuperAdmins(id);
        if (remaining === 0) {
          return NextResponse.json(
            {
              ok: false,
              error: "Cannot deactivate the last active Super Admin account. Promote another user to Super Admin and activate them first.",
            },
            { status: 400 }
          );
        }
      }
    }

    // ── Emergency 2FA Reset (SUPER_ADMIN recovery for locked-out admins) ──
    if (body.resetTwoFactor === true) {
      if (isSelf) {
        return NextResponse.json(
          { ok: false, error: "Disable your own 2FA with a code from your authenticator app (POST /api/admin/2fa/disable)." },
          { status: 400 }
        );
      }
      updateData.twoFactorEnabled = false;
      updateData.twoFactorSecret = null;
      updateData.twoFactorBackupCodes = null;
    }

    // ── Role change validation ─────────────────────────────────────
    // Only SUPER_ADMIN can change roles (enforced above), so we just need to
    // validate the requested role value and protect the last super admin.
    if (body.role !== undefined) {
      const validRoles = ["ADMIN", "SUPER_ADMIN"];
      if (typeof body.role !== "string" || !validRoles.includes(body.role)) {
        const msg = "Invalid role. Must be ADMIN or SUPER_ADMIN.";
        return NextResponse.json(
          { ok: false, error: msg, field: "role", errors: [{ name: "role", message: msg }] },
          { status: 400 }
        );
      }
      updateData.role = body.role;

      // If demoting a SUPER_ADMIN to ADMIN, make sure at least one other
      // active SUPER_ADMIN would remain.
      if (body.role === "ADMIN") {
        const target = await db.adminUser.findUnique({ where: { id }, select: { role: true, active: true } });
        if (target?.role === "SUPER_ADMIN" && target.active) {
          const remaining = await countActiveSuperAdmins(id);
          if (remaining === 0) {
            return NextResponse.json(
              {
                ok: false,
                error: "Cannot demote the last active Super Admin. Promote another user first.",
              },
              { status: 400 }
            );
          }
        }
      }
    }

    const userRecord = await db.adminUser.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        active: true,
        profileImage: true,
        twoFactorEnabled: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    // Immediately terminate active sessions when disabling a user, changing their
    // password, or resetting their 2FA recovery state.
    if (updateData.active === false || updateData.passwordHash || body.resetTwoFactor === true) {
      await revokeUserSessions(id);
    }

    return NextResponse.json({ ok: true, user: userRecord });
  } catch (err: unknown) {
    if ((err as { code?: string })?.code === "P2002") {
      const msg = "Email already exists.";
      return NextResponse.json(
        { ok: false, error: msg, field: "email", errors: [{ name: "email", message: msg }] },
        { status: 409 }
      );
    }
    // update() throws P2025 when no user has that id — a 404, not a 500.
    if ((err as { code?: string })?.code === "P2025") {
      return NextResponse.json({ ok: false, error: "User not found" }, { status: 404 });
    }
    console.error("[users PUT]", err);
    return NextResponse.json({ ok: false, error: "Failed" }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { user, error } = await apiSuperAdmin(req);
  if (error) return error;
  try {
    const { id } = await params;
    // Prevent self-deletion
    if (user!.id === id) {
      return NextResponse.json({ ok: false, error: "You cannot delete your own account." }, { status: 400 });
    }

    // ── Block deleting the last active SUPER_ADMIN ──────────────────
    // Even though self-deletion is blocked above, an admin could still
    // delete ANOTHER super-admin and end up as the only remaining one —
    // that's fine. But we must prevent the case where there are exactly
    // two super-admins and one deletes the other, leaving one. Actually
    // the QA spec says "leave zero active SUPER_ADMIN accounts" — so we
    // only block when the count AFTER deletion would be zero.
    const target = await db.adminUser.findUnique({ where: { id }, select: { role: true, active: true } });
    if (target?.role === "SUPER_ADMIN" && target.active) {
      const remaining = await countActiveSuperAdmins(id);
      if (remaining === 0) {
        return NextResponse.json(
          {
            ok: false,
            error: "Cannot delete the last active Super Admin account. Promote another user to Super Admin first.",
          },
          { status: 400 }
        );
      }
    }

    // deleteMany (instead of delete) so an unknown id is a 404 rather than
    // Prisma's P2025 turning into a 500.
    const deleted = await db.adminUser.deleteMany({ where: { id } });
    if (deleted.count === 0) {
      return NextResponse.json({ ok: false, error: "User not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch { return NextResponse.json({ ok: false, error: "Failed" }, { status: 500 }); }
}
