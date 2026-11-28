import type { Metadata } from "next";
import CardNotFound from "@/components/public/CardNotFound";

// Shown when a QR code / short link does not lead to a published card.
export const metadata: Metadata = {
  title: "Contact card not found",
  robots: { index: false, follow: false },
};

export default function CardNotFoundPage() {
  return <CardNotFound />;
}
