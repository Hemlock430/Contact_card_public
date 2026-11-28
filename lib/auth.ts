import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { db } from "./db";
import { randomBytes, createHash } from "crypto";
import { getClientIp } from "./client-ip";

const SESSION_COOKIE = "hemlock_admin_session";
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

// =========================================================
// SESSION TOKEN HASHING (Part 4)
// Session tokens are hashed with SHA-256 before storage.
// The raw token is only ever in the browser cookie.
// =========================================================

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// =========================================================
// PASSWORD HASHING
// =========================================================

export async function hashPassword(password: string): Promise<string> {
  const salt = await bcrypt.genSalt(12);
  return bcrypt.hash(password, salt);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

// =========================================================
// SESSION MANAGEMENT
// =========================================================

export async function createSession(
  adminUserId: string,
  userAgent: string,
  req?: Request
): Promise<string> {
  const token = randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);
  const parsed = parseUserAgent(userAgent);
  const ip = req ? getClientIp(req) : null;

  await db.session.create({
    data: {
      adminUserId,
      token: tokenHash,
      browser: parsed.browser,
      device: parsed.device,
      os: parsed.os,
      ipAddress: ip && ip !== "unknown" ? ip : null,
      expiresAt: new Date(Date.now() + SESSION_DURATION_MS),
    },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    // (QA M3): Tighten SameSite from "lax" to "strict".
    // Admin pages don't need to be reachable via top-level navigation
    // from external links — admins type the URL directly. "strict"
    // blocks the cookie from being sent on ANY cross-site request,
    // including top-level GETs (which "lax" allows). This is stronger
    // CSRF defense (paired with the new checkOrigin() enforcement).
    // Side-effect: clicking an external link TO /superadmin/* from
    // an email/IM will require a re-auth on the first visit — that's
    // acceptable for an admin panel.
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_DURATION_MS / 1000,
  });

  return token;
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (token) {
    const tokenHash = hashToken(token);
    await db.session.deleteMany({ where: { token: tokenHash } }).catch(() => {});
  }
  cookieStore.set(SESSION_COOKIE, "", { path: "/", maxAge: 0 });
}

const LAST_ACTIVE_THROTTLE_MS = 5 * 60 * 1000;

export async function getSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const tokenHash = hashToken(token);
  const session = await db.session.findUnique({
    where: { token: tokenHash },
    include: { adminUser: true },
  });

  if (!session) return null;
  if (session.expiresAt < new Date()) {
    await db.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  if (!session.adminUser.active) return null;

  const ageMs = Date.now() - new Date(session.lastActiveAt).getTime();
  if (ageMs > LAST_ACTIVE_THROTTLE_MS) {
    await db.session
      .update({
        where: { id: session.id },
        data: { lastActiveAt: new Date() },
      })
      .catch(() => {});
  }

  return session;
}

export async function getCurrentUser() {
  const session = await getSession();
  return session?.adminUser ?? null;
}

export async function revokeUserSessions(adminUserId: string): Promise<void> {
  await db.session.deleteMany({ where: { adminUserId } }).catch(() => {});
}

export async function requireAuth(): Promise<NonNullable<Awaited<ReturnType<typeof getSession>>>> {
  const session = await getSession();
  if (!session) {
    throw new Error("UNAUTHORIZED");
  }
  // : mustChangePassword feature removed per user request.
  // Previously this threw PASSWORD_CHANGE_REQUIRED for admins
  // who hadn't yet changed the seeded default password. The user
  // found this annoying and asked for the feature to be removed
  // entirely. The flag is still set in the DB but no longer enforced.
  return session;
}

export async function requireSuperAdmin() {
  const session = await requireAuth();
  if (session.adminUser.role !== "SUPER_ADMIN") {
    throw new Error("FORBIDDEN");
  }
  return session;
}

// =========================================================
// USER AGENT PARSING
// =========================================================

/** Major version of the first capture of `re` in `ua`, or null. */
function uaVersion(ua: string, re: RegExp): string | null {
  const m = ua.match(re);
  return m ? m[1].split(".")[0] : null;
}

// Browser tokens, most specific first. Most browsers carry another
// browser's token as well — Edge and Opera contain "Chrome/", every WebKit
// and Blink browser contains "Safari/", iOS Chrome is "CriOS/" — so the
// order of these checks decides the result.
const BROWSER_PATTERNS: ReadonlyArray<readonly [string, RegExp]> = [
  ["Edge", /\bEdg(?:e|A|iOS)?\/([\d.]+)/],
  ["Opera", /\b(?:OPR|Opera)[\s/]([\d.]+)/],
  ["Firefox", /\b(?:Firefox|FxiOS)\/([\d.]+)/],
  ["Chrome", /\b(?:Chrome|CriOS)\/([\d.]+)/],
  // Safari states its version in "Version/x" and its build in "Safari/y".
  ["Safari", /\bVersion\/([\d.]+).*\bSafari\/[\d.]+/],
  ["Safari", /\bSafari\/([\d.]+)/],
];

function parseUserAgent(ua: string): {
  browser: string;
  device: string;
  os: string;
} {
  const uaLower = ua.toLowerCase();
  let browser = "Unknown";
  let device = "Desktop";
  let os = "Unknown";

  for (const [name, re] of BROWSER_PATTERNS) {
    const version = uaVersion(ua, re);
    if (version !== null) {
      browser = `${name} ${version}`;
      break;
    }
  }

  // Android UAs contain "Linux", iPhone/iPad UAs contain "Mac OS X" — so the
  // mobile systems have to be checked before the desktop ones.
  if (uaLower.includes("android")) os = "Android";
  else if (uaLower.includes("iphone") || uaLower.includes("ipad") || uaLower.includes("ipod"))
    os = "iOS";
  else if (uaLower.includes("cros")) os = "ChromeOS";
  else if (uaLower.includes("windows")) os = "Windows";
  else if (
    uaLower.includes("mac os") ||
    uaLower.includes("macos") ||
    uaLower.includes("macintosh")
  )
    os = "macOS";
  else if (uaLower.includes("linux") || uaLower.includes("x11")) os = "Linux";

  // Android tablets report "Android" without "Mobile".
  if (
    uaLower.includes("ipad") ||
    uaLower.includes("tablet") ||
    (uaLower.includes("android") && !uaLower.includes("mobile"))
  )
    device = "Tablet";
  else if (
    uaLower.includes("mobile") ||
    uaLower.includes("iphone") ||
    uaLower.includes("ipod")
  )
    device = "Mobile";

  return { browser, device, os };
}

export { SESSION_COOKIE };
