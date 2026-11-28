/**
 * (redirects) layout — renders children bare. Same idea as (contact-cards)
 * layout — these routes don't need the public Header1 / Footer2 chrome because
 * they're either redirects (no UI) or self-contained hidden pages.
 *
 * We rely on middleware to set x-admin-route=1 on /c/* paths so the root
 * layout skips its public-chrome wrapper.
 */
export default function RedirectsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
