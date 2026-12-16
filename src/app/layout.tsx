import type { Metadata } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import "./globals.css";

const barlow = Barlow({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-barlow",
});

const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-barlow-condensed",
});

export const metadata: Metadata = {
  title: "Body Tone Gym — Management & Biometric Gate",
  description: "Self-hosted gym membership, check-in, and biometric gate control system.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-ZA" className={`dark ${barlow.variable} ${barlowCondensed.variable}`}>
      <body className="min-h-screen bg-[#09090b] font-sans text-zinc-100 antialiased selection:bg-[#ef4444]/30 selection:text-white">
        <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(circle_at_top_left,rgba(255,45,61,0.14),transparent_45%),radial-gradient(circle_at_top_right,rgba(255,122,24,0.10),transparent_40%)]" />
        {children}
      </body>
    </html>
  );
}