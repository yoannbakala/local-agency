import type { Metadata } from "next";
import { Cormorant_Garamond, DM_Sans } from "next/font/google";
import "./globals.css";

const serif = Cormorant_Garamond({
  variable: "--font-serif",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  style: ["normal", "italic"],
});

const sans = DM_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "ÉCLAT Perfume Bar — A Scent of Every Event",
  description:
    "Elevate your celebrations with an interactive luxury fragrance experience. ÉCLAT brings the art of fragrance to your most memorable occasions throughout Chicagoland.",
  keywords: [
    "mobile perfume bar",
    "fragrance experience",
    "Chicago events",
    "luxury event service",
    "wedding perfume bar",
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable}`}>
      <body className="font-[family-name:var(--font-sans)]">{children}</body>
    </html>
  );
}
