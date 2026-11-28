import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ ok: false }, { status: 401 });
    }
    return NextResponse.json({
      ok: true,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        profileImage: user.profileImage || null,
        // : mustChangePassword feature removed per user request.
        // The flag is no longer enforced anywhere — return false so
        // any client code that still reads it skips the modal.
        mustChangePassword: false,
        twoFactorEnabled: (user as { twoFactorEnabled?: boolean }).twoFactorEnabled === true,
      },
    });
  } catch {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
}
