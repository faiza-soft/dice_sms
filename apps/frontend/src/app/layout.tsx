import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import { Toaster } from "react-hot-toast";
import { SiteBanner } from "@/components/SiteBanner";
import { ThemeProvider } from "@/components/ThemeProvider";
import { TawkToWidget } from "@/components/TawkToWidget";
import "./globals.css";
import { visitorHeaders } from "@/lib/visitorHeaders";

// Runs before React hydrates, so the page never paints the wrong theme and
// then flips (FOUC) — reads the same "theme" localStorage key
// ThemeProvider itself reads afterward, just to keep the two in sync.
const THEME_INIT_SCRIPT = `
(function () {
  try {
    var t = localStorage.getItem('theme') || 'system';
    var isDark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', isDark);
  } catch (e) {}
})();
`;

// Google tag (gtag.js) — loads on every route via the root layout.
const GA_MEASUREMENT_ID = "G-09QDVRGBGK";

const CORE_API_URL = process.env.CORE_API_URL ?? "http://backend:3000";

async function getBanner(): Promise<{ message: string; isEnabled: boolean }> {
  const visitor = await visitorHeaders();
  try {
    const res = await fetch(`${CORE_API_URL}/banner`, { cache: "no-store", headers: visitor });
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
      // The inline theme script below adds/removes "dark" on this element
      // before React hydrates (to avoid a flash of the wrong theme) — React
      // then sees a className that doesn't match what it rendered
      // server-side and logs a hydration-mismatch warning for this one
      // attribute. That's expected and harmless (the same pattern every
      // dark-mode library uses); this just tells React not to warn about it.
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        {/* beforeInteractive, not a raw <script> tag — Next.js 16 logs
            "Scripts inside React components are never executed when
            rendering on the client" for a plain <script> here, since the
            App Router can re-render this tree on the client (route
            transitions) where a bare script element is inert. next/script's
            beforeInteractive strategy is the documented way to inject a
            script into the initial server HTML from the root layout and
            have Next.js itself guarantee it actually executes, still before
            hydration — same no-FOUC timing as before.
            Inline content passed as `children` (a plain string), not
            `dangerouslySetInnerHTML` — Next 16.2.5's CVE-2026-44580 fix
            (HTML-escaping beforeInteractive inline content before
            embedding) changed dangerouslySetInnerHTML's render path enough
            to trip this exact same "script tag" dev warning again on this
            one prop; `children` goes through next/script's normal inline-
            script handling (already used below for gtag-init) and doesn't
            hit it. */}
        <Script id="theme-init" strategy="beforeInteractive">
          {THEME_INIT_SCRIPT}
        </Script>
        <Script
          src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`}
          strategy="afterInteractive"
        />
        <Script id="gtag-init" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', '${GA_MEASUREMENT_ID}');
          `}
        </Script>
        <ThemeProvider>
          <SiteBanner message={banner.message} isEnabled={banner.isEnabled} />
          {children}
          <Toaster position="top-center" />
        </ThemeProvider>
        {/* Mounted once here, not per route group — see its own comment on
            why (Tawk.to's widget DOM outlives React's layout tree). */}
        <TawkToWidget />
      </body>
    </html>
  );
}
