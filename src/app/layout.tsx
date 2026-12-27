import type { Metadata } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import { Announcer } from "@/components/announcer";
import { Header } from "@/components/header";
import "./globals.css";

// Designed by the Braille Institute for readers with low vision.
const atkinson = Atkinson_Hyperlegible_Next({
  variable: "--font-atkinson",
  subsets: ["latin"],
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  title: { default: "ScribeConnect", template: "%s | ScribeConnect" },
  description: "Find a verified volunteer to write your exam for you, with a backup if they cancel.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // Browser extensions add attributes to <html>; this ignores them on this tag only.
    <html lang="en" className={`${atkinson.variable} antialiased`} suppressHydrationWarning>
      <body className="font-sans">
        <a href="#main" className="btn btn-main sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-10">
          Skip to main content
        </a>
        <Header />
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[68rem] px-4 pb-28 pt-8 outline-none sm:px-6 md:pb-12">
          {children}
        </main>
        <Announcer />
      </body>
    </html>
  );
}