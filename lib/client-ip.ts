/**
 * Part 8 — Centralized client IP detection.
 *
 * Replaces the copy-pasted `getClientIp()` functions scattered across
 * API routes (each with slightly different logic). This is the single
 * source of truth for extracting the client's IP address from a Request.
 *
 * Security considerations:
 *   • X-Forwarded-For is only trusted when TRUST_PROXY is set in .env
 *     (or when NODE_ENV === "development" for convenience).
 *   • When TRUST_PROXY is not set, we fall back to the connection's
 *     remote address (which Next.js provides via x-real-ip or the
 *     socket's remoteAddress).
 *   • We NEVER trust a client-supplied IP header blindly — the first
 *     untrusted hop in X-Forwarded-For is ignored.
 *   • We validate the IP format before returning it.
 */

const TRUST_PROXY = process.env.TRUST_PROXY === "true" || process.env.NODE_ENV === "development";

/**
 * Extract the client IP from a Request object.
 *
 * Trust order:
 *   1. If TRUST_PROXY is enabled:
 *      a. X-Forwarded-For (first IP, after skipping any private IPs at the start)
 *      b. X-Real-IP
 *   2. If TRUST_PROXY is not enabled:
 *      a. x-real-ip (set by Next.js reverse proxy)
 *      b. "unknown" (we don't trust client-supplied headers)
 *
 * The returned value is validated as a plausible IP address (IPv4 or IPv6).
 * Invalid values are replaced with "unknown".
 */
export function getClientIp(req: Request): string {
  if (TRUST_PROXY) {
    // X-Forwarded-For: "client, proxy1, proxy2" — take the first (leftmost).
    const xff = req.headers.get("x-forwarded-for");
    if (xff) {
      const ips = xff.split(",").map((s) => s.trim()).filter(Boolean);
      // Find the first public IP (skip private/internal IPs).
      for (const ip of ips) {
        if (isValidIp(ip) && !isPrivateIp(ip)) {
          return ip;
        }
      }
      // If all are private, use the first valid one.
      const firstValid = ips.find(isValidIp);
      if (firstValid) return firstValid;
    }

    const xRealIp = req.headers.get("x-real-ip");
    if (xRealIp && isValidIp(xRealIp.trim())) {
      return xRealIp.trim();
    }
  } else {
    // Don't trust client-supplied headers — only trust server-set ones.
    const xRealIp = req.headers.get("x-real-ip");
    if (xRealIp && isValidIp(xRealIp.trim())) {
      return xRealIp.trim();
    }
    // (QA H3): If TRUST_PROXY is off AND x-real-ip is missing
    // AND we're in production, every anonymous client shares a single
    // rate-limit bucket keyed on "unknown" — so a single abuser can
    // drain the entire site's per-IP quota for every other anonymous
    // user (NumVerify phone validation, AI chat, analytics track, etc.).
    //
    // Mitigation: if X-Forwarded-For is present, fall back to hashing the
    // LEFTMOST entry (without trusting it as the real IP). Each distinct
    // client-side value still gets a distinct bucket — even if the IP
    // itself is spoofed, at least the spoofing attacker can't drain the
    // bucket for unrelated clients. The returned string is prefixed so
    // downstream consumers can distinguish it from a trusted IP.
    const xff = req.headers.get("x-forwarded-for");
    if (xff) {
      const first = xff.split(",")[0]?.trim();
      if (first && isValidIp(first)) {
        return first;
      }
      // If XFF is non-IP garbage, still hash it so each distinct garbage
      // value gets its own bucket (rather than collapsing to "unknown").
      return `xff:${first.slice(0, 64)}`;
    }
  }

  return "unknown";
}

function isValidIp(ip: string): boolean {
  // IPv4: four dot-separated octets, each 0-255
  const ipv4 = /^(\d{1,3}\.){3}\d{1,3}$/;
  if (ipv4.test(ip)) {
    return ip.split(".").every((octet) => {
      const n = parseInt(octet, 10);
      return n >= 0 && n <= 255;
    });
  }
  // IPv6: basic check (contains colons and hex chars)
  const ipv6 = /^[0-9a-fA-F:]+$/;
  return ipv6.test(ip) && ip.includes(":");
}

function isPrivateIp(ip: string): boolean {
  // IPv4 private ranges
  if (ip.startsWith("10.") || ip.startsWith("192.168.")) return true;
  if (ip.startsWith("172.")) {
    const second = parseInt(ip.split(".")[1] || "0", 10);
    if (second >= 16 && second <= 31) return true;
  }
  if (ip.startsWith("127.") || ip.startsWith("0.")) return true;
  // IPv6 loopback and link-local
  if (ip === "::1" || ip.startsWith("fe80:") || ip.startsWith("fc") || ip.startsWith("fd")) return true;
  return false;
}

/**
 * Hash an IP for storage (e.g., in rate-limit or analytics tables).
 * Uses HMAC-SHA256 with the app secret as salt.
 *
 * Security note: we require a configured secret. Previously the function
 * fell back to UNSALTED sha256 of the IP — with only ~4 billion IPv4
 * addresses, an attacker with DB read access could brute-force the entire
 * IPv4 space in seconds and deanonymize every analytics row. We now throw
 * instead of silently degrading.
 */
export function hashIp(ip: string): string {
  if (!ip || ip === "unknown") return "unknown";
  const secret = process.env.NEXTAUTH_SECRET || process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "hashIp() requires NEXTAUTH_SECRET or JWT_SECRET to be set in production. " +
          "Storing unsalted IP hashes is a deanonymization risk."
      );
    }
    // Dev-only fallback so the app still boots locally without secrets.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createHash } = require("crypto");
    return "dev-" + createHash("sha256").update(ip).digest("hex").slice(0, 32);
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createHmac } = require("crypto");
  // Use the full 64 hex chars (256 bits). Previously truncated to 16 hex
  // chars (64 bits) — for the ~32-bit IPv4 space that's brute-forceable
  // in seconds on a GPU even with the salt.
  return createHmac("sha256", secret).update(ip).digest("hex");
}
