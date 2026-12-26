import type { Metadata, Viewport } from "next";
import { Geist, Noto_Sans_Arabic, Noto_Sans_Bengali } from "next/font/google";
import { APP_CONFIG } from "@/lib/config";
import { OfflineStatus } from "@/components/OfflineStatus";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const notoArabic = Noto_Sans_Arabic({
  variable: "--font-noto-arabic",
  subsets: ["arabic"],
  weight: ["400", "600", "700"],
  display: "swap",
});

const notoBengali = Noto_Sans_Bengali({
  variable: "--font-noto-bengali",
  subsets: ["bengali"],
  weight: ["400", "600", "700"],
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#0b5d56",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: `${APP_CONFIG.name} — Multilingual Community Help Hub`,
  description:
    "Anonymous, multilingual, verified local help in Metro Detroit (Wayne, Oakland & Macomb) for newcomers, free food pantries, addiction recovery, shelter, free health clinics, and legal aid.",
  manifest: "/manifest.webmanifest",
  openGraph: {
    title: `${APP_CONFIG.name} — Multilingual Community Help Hub`,
    description:
      "Free, verified local resources across Metro Detroit in English, Arabic (RTL), Spanish, Bosnian, and Bengali — no login required.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      dir="ltr"
      className={`${geistSans.variable} ${notoArabic.variable} ${notoBengali.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#f8f7f3] text-slate-900">
        <OfflineStatus />
        {children}
      </body>
    </html>
  );
}
