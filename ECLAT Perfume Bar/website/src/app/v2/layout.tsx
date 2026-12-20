import type { Metadata } from "next";
import { Playfair_Display, Raleway } from "next/font/google";
import "./v2.css";

const serif = Playfair_Display({
  variable: "--font-v2-serif",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
});

const sans = Raleway({
  variable: "--font-v2-sans",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "ÉCLAT Perfume Bar — Luxury Mobile Fragrance Experience",
  description:
    "An immersive luxury fragrance experience for your most memorable celebrations. ÉCLAT — Chicagoland's premier mobile perfume bar.",
};

export default function V2Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`${serif.variable} ${sans.variable} v2-root`}>
      {children}
    </div>
  );
}
