import type { Metadata } from "next"
import { Geist, Geist_Mono, Noto_Sans_Arabic } from "next/font/google"
import { cookies } from "next/headers"
import Script from "next/script";

import "@workspace/ui/globals.css"
import { Providers } from "@/components/providers"
import { ToasterProvider } from "@/components/toaster-provider"
import { LOCALE_COOKIE_NAME } from "@/lib/i18n/server"
import type { Locale } from "@/lib/i18n/config"

const fontSans = Geist({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
  preload: true,
})

const fontMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
  preload: true,
})

const fontArabic = Noto_Sans_Arabic({
  subsets: ["arabic"],
  variable: "--font-arabic",
  weight: ["400", "500", "600", "700"],
  display: "swap",
  preload: true,
})

export const metadata: Metadata = {
  title: {
    default: "Halaty — Your Personal Health Records",
    template: "%s | Halaty",
  },
  description:
    "Store medical documents, imaging studies, lab results, medications, and vital signs — all in one secure place. AI-powered extraction, family profiles, and easy sharing with doctors.",
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  // Read locale from cookie to prevent RTL flicker
  const cookieStore = await cookies()
  const localeCookie = cookieStore.get(LOCALE_COOKIE_NAME)
  const locale: Locale = (localeCookie?.value === "ar" || localeCookie?.value === "en")
    ? localeCookie.value
    : "en"
  const dir = locale === "ar" ? "rtl" : "ltr"

  return (
    <html lang={locale} dir={dir} suppressHydrationWarning>
      <head>
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        {process.env.NODE_ENV === "development" && (
          <Script
            src="//unpkg.com/react-grab/dist/index.global.js"
            crossOrigin="anonymous"
            strategy="beforeInteractive"
          />
        )}
        {process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID && (
          <>
            <Script
              src={`https://www.googletagmanager.com/gtag/js?id=${process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID}`}
              strategy="afterInteractive"
            />
            <Script id="google-analytics" strategy="afterInteractive">
              {`
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());
                gtag('config', '${process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID}', { anonymize_ip: true });
              `}
            </Script>
          </>
        )}
      </head>
      <body
        className={`${fontSans.variable} ${fontMono.variable} ${fontArabic.variable} font-sans antialiased rtl:font-arabic`}
        suppressHydrationWarning
      >
        <Providers initialLocale={locale}>
          {children}
          <ToasterProvider />
        </Providers>
      </body>
    </html>
  )
}
