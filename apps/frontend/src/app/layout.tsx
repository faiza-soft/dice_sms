import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "sonner";
import { SiteBanner } from "@/components/SiteBanner";
import "./globals.css";

const CORE_API_URL = process.env.CORE_API_URL ?? "http://backend:3000";

async function getBanner(): Promise<{ message: string; isEnabled: boolean }> {
  try {
    const res = await fetch(`${CORE_API_URL}/banner`, { cache: "no-store" });
    if (!res.ok) return { message: "", isEnabled: false };
    return await res.json();
  } catch {
    return { message: "", isEnabled: false };
  }
}

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://dicesms.com";
const TITLE = "DiceSMS — Rent a number. Get the code.";
const DESCRIPTION =
  "Rent a disposable phone number for SMS/OTP verification — WhatsApp, Telegram, banks, and hundreds more. Pay only if the code actually arrives.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: TITLE, template: "%s · DiceSMS" },
  description: DESCRIPTION,
  keywords: ["virtual phone number", "SMS verification", "OTP", "temporary number", "sms-activate alternative"],
  openGraph: {
    type: "website",
    siteName: "DiceSMS",
    title: TITLE,
    description: DESCRIPTION,
    url: SITE_URL,
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "DiceSMS" }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/og-image.png"],
  },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const banner = await getBanner();

  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <SiteBanner message={banner.message} isEnabled={banner.isEnabled} />
        {children}
        <Toaster position="top-center" richColors />
      </body>
    </html>
  );
}
