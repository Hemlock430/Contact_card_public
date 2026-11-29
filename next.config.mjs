/**
 * Minimal Next.js config. The public agency site is gone, so the webpack
 * workarounds (GSAP/Turbopack conflicts, Windows EBUSY cache fixes) and the
 * remote image host allowlist were removed with it. Kept: the security headers.
 */

const isDev = process.env.NODE_ENV === "development";

// Development only: the Next.js dev overlay / React Fast Refresh call eval(),
// and the HMR websocket talks to the dev server on localhost. Without these
// the browser blocks them and the dev console fills with CSP errors.
const scriptSrc = isDev
  ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
  : "script-src 'self' 'unsafe-inline'";
const connectSrc = isDev
  ? "connect-src 'self' http://localhost:* http://127.0.0.1:* ws://localhost:* ws://127.0.0.1:*"
  : "connect-src 'self'";

/** @type {import("next").NextConfig} */
const nextConfig = {
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          // Prevent MIME-type sniffing
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Prevent clickjacking — site must not be framed
          { key: "X-Frame-Options", value: "DENY" },
          // Don't send referrer to external sites (only origin)
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Restrict browser features
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
          },
          // HSTS — only sent over HTTPS in production
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains; preload" },
          // CSP — inline styles are required by next/font; the contact card
          // renders its own <style> blocks. No external scripts/frames needed.
          // In development 'unsafe-eval' (dev overlay / Fast Refresh) and the
          // localhost HMR endpoints are added; production stays strict.
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              scriptSrc,
              "style-src 'self' 'unsafe-inline'",
              "font-src 'self' data:",
              "img-src 'self' data: blob: https:",
              "media-src 'self' blob:",
              connectSrc,
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self'",
              "frame-ancestors 'none'",
            ].join("; "),
          },
        ],
      },
      {
        // Uploaded SVGs opened directly in a tab: no scripts at all (not even inline
        // ones), nothing loaded, sandboxed. Listed AFTER the rule above on purpose —
        // when two rules set the same header, the later one wins. Inside <img> tags
        // SVG never runs scripts, so cards and QR codes are not affected.
        source: "/uploads/:file(.+\\.svg)",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
