import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiSuperAdmin } from "@/lib/api-auth";
import { getSession } from "@/lib/auth";

export async function GET() {
  const { error } = await apiSuperAdmin();
  if (error) return error;
  try {
    const [currentSession, sessions] = await Promise.all([
      getSession(),
      db.session.findMany({
        where: { expiresAt: { gt: new Date() } },
        include: {
          adminUser: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true,
              profileImage: true,
            },
          },
        },
        orderBy: [{ lastActiveAt: "desc" }],
        take: 50,
      }),
    ]);
    return NextResponse.json({
      ok: true,
      sessions: sessions.map((s) => ({
        id: s.id,
        adminUserId: s.adminUserId,
        adminName: s.adminUser.name,
        adminEmail: s.adminUser.email,
        adminRole: s.adminUser.role,
        adminProfileImage: s.adminUser.profileImage,
        browser: s.browser,
        device: s.device,
        os: s.os,
        ipAddress: s.ipAddress,
        loginAt: s.loginAt,
        lastActiveAt: s.lastActiveAt,
        expiresAt: s.expiresAt,
        isCurrent: currentSession?.id === s.id,
      })),
    });
  } catch {
    return NextResponse.json({ ok: false, error: "Failed" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const { error } = await apiSuperAdmin(req);
  if (error) return error;
  try {
    const { searchParams } = new URL(req.url);
    const scope = searchParams.get("scope");
    const targetUserId = searchParams.get("userId");
    const sessionId = searchParams.get("id");

    if (scope === "others") {
      const currentSession = await getSession();
      await db.session.deleteMany({
        where: currentSession ? { NOT: { id: currentSession.id } } : {},
      });
      return NextResponse.json({ ok: true });
    }

    if (targetUserId) {
      await db.session.deleteMany({ where: { adminUserId: targetUserId } });
      return NextResponse.json({ ok: true });
    }

    if (sessionId) {
      await db.session.deleteMany({ where: { id: sessionId } });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Failed" }, { status: 500 });
  }
}
