import { NextResponse } from "next/server";
import { destroySession } from "@/lib/auth";
import { checkOrigin } from "@/lib/csrf";

export async function POST(req: Request) {
  // CSRF FIX: Validate Origin/Referer on logout to prevent CSRF logout
  // attacks (a malicious site could force-logout the admin by POSTing here).
  const csrfError = checkOrigin(req);
  if (csrfError) return csrfError;
  try {
    await destroySession();
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Logout API error:", error);
    return NextResponse.json(
      { ok: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
