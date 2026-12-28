import type { Metadata, Viewport } from "next";
import {
  Geist,
  Plus_Jakarta_Sans,
  Noto_Sans_Arabic,
  Noto_Sans_Bengali,
  Noto_Sans_Thai,
} from "next/font/google";
import { APP_CONFIG } from "@/lib/config";
import { OfflineStatus } from "@/components/OfflineStatus";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  display: "swap",
});

const notoArabic = Noto_Sans_Arabic({
  variable: "--font-noto-arabic",
  subsets: ["arabic"],
  weight: ["400", "600", "700"],
  display: "swap",
  preload: false,
});

const notoBengali = Noto_Sans_Bengali({
  variable: "--font-noto-bengali",
  subsets: ["bengali"],
  weight: ["400", "600", "700"],
  display: "swap",
  preload: false,
});

const notoThai = Noto_Sans_Thai({
  variable: "--font-noto-thai",
  subsets: ["thai"],
  weight: ["400", "600", "700"],
  display: "swap",
  preload: false,
});

export const viewport: Viewport = {
  themeColor: "#063b36",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: `${APP_CONFIG.name} — Multilingual Community Help Hub`,
  description:
    "Anonymous, multilingual, verified local help for newcomers, free food pantries, addiction recovery, shelter, free health clinics, and legal aid.",
  manifest: "/manifest.webmanifest",
  openGraph: {
    title: `${APP_CONFIG.name} — Multilingual Community Help Hub`,
    description:
      "Free, verified local resources in English, Arabic (RTL), Spanish, Bosnian, and Bengali — no login required.",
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
      className={`${geistSans.variable} ${plusJakarta.variable} ${notoArabic.variable} ${notoBengali.variable} ${notoThai.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-[#f4f6f5] text-slate-900">
        <OfflineStatus />
        {children}
      </body>
    </html>
  );
}
