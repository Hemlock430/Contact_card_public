/**
 * (contact-cards) layout — renders children bare with NO public-site chrome
 * (no Header1, no MenuRuntimeShell, no Footer2).
 *
 * Why: the contact-card page (/contact/<code>?sharer_id=...) is a hidden,
 * self-contained card modeled on contact-card.html. The HTML design has its
 * OWN minimal header (the V-Chitra logo + theme toggle inside the card),
 * and intentionally does NOT include the public site's main nav, the
 * hamburger menu, the scroll-progress bar, the custom cursor, etc.
 *
 * The root app/layout.tsx still wraps every route with <TemplateRuntimeProvider>
 * (Lenis smooth-scroll + GSAP ScrollTrigger) — those are harmless on a
 * single-viewport card page. This layout just SKIPS the page-level chrome
 * (Header1 + MenuRuntimeShell + ScrollProgress) so the card appears alone
 * on the screen.
 *
 * : NO public page links to /contact/[code] — only the admin's QR
 * code + shareable URL reveal it. The page is also marked `noindex` via
 * the per-route metadata export on the page itself.
 */
export default function ContactCardsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
