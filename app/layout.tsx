import { Poppins } from "next/font/google";
import type { Metadata, Viewport } from "next";

/**
 * Root layout — minimal. The original public agency site (global
 * template.css, gradient theming, chrome wrappers, smooth-scroll
 * providers) was removed with the site itself. Only two route groups
 * remain: the public contact card (fully self-styled) and the admin.
 *
 * Poppins is loaded via next/font/google so the contact card keeps its
 * original typography without any external CDN dependency.
 */
const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Contact Card",
  description: "Shareable digital contact card.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={poppins.variable}>
      <body>{children}</body>
    </html>
  );
}
