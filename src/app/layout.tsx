import type { Metadata } from "next";
import { Geist, Geist_Mono, Bricolage_Grotesque, Fraunces } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  display: "swap",
});

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  display: "swap",
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  style: ["italic", "normal"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "REKVON — Cinematic Story Studio",
  description:
    "REKVON turns the best manhwa, manga, and web novels into cinematic narrations — and gives creators the studio, growth, and tech to scale. One platform.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${geistSans.variable} ${geistMono.variable} ${bricolage.variable} ${fraunces.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-ink text-bone overflow-x-hidden">
        {/* Warm filmic base wash */}
        <div className="reel-bg" aria-hidden />
        {/* Content */}
        <div className="relative z-[1] flex flex-col min-h-full">{children}</div>
        {/* Film grain — cinematic signature, sits above everything */}
        <div className="grain" aria-hidden />
      </body>
    </html>
  );
}
