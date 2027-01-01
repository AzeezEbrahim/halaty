import type { Metadata } from "next"
import { Geist, Geist_Mono, Noto_Sans_Arabic } from "next/font/google"
import { cookies, headers } from "next/headers"
import Script from "next/script";

import "@workspace/ui/globals.css"
import { Providers } from "@/components/providers"
import { ToasterProvider } from "@/components/toaster-provider"
import { LOCALE_COOKIE_NAME } from "@/lib/i18n/server"
import type { Locale } from "@/lib/i18n/config"
import { extractLocaleFromPathname } from "@/lib/i18n/routing"
import { SOURCE_URL } from "@/lib/constants/site"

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

const siteUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://halaty.org"

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Halaty — Open Source Personal Health Records",
    template: "%s | Halaty",
  },
  description:
    "Open source app for your family's medical records. AI reads your lab results, charts them over time, and lets you share them with any doctor in one link.",
  // The card that shows when someone shares a link. Title and text come from each page.
  openGraph: {
    type: "website",
    siteName: "Halaty",
    images: [{ url: "/og.png", width: 1280, height: 640, alt: "Halaty: all your medical records in one place" }],
  },
  twitter: { card: "summary_large_image", images: ["/og.png"] },
}

const ORGANIZATION_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Halaty",
  url: siteUrl,
  logo: `${siteUrl}/logo-black-en.svg`,
  email: "support@halaty.org",
  sameAs: [siteUrl, SOURCE_URL],
} as const

const SOFTWARE_APPLICATION_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Halaty",
  url: siteUrl,
  applicationCategory: "HealthApplication",
  operatingSystem: "Web",
  license: "https://www.gnu.org/licenses/agpl-3.0.html",
  description:
    "Open source personal health records platform: store medical documents, DICOM imaging, lab results, medications, voice notes, and vital signs. AI extraction, family profiles, and shareable case studies for doctors.",
  offers: {
    "@type": "AggregateOffer",
    priceCurrency: "SAR",
    lowPrice: "0",
  },
} as const

const SOURCE_CODE_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "SoftwareSourceCode",
  name: "Halaty",
  description: "Open source, self-hosted personal health record app for families.",
  codeRepository: SOURCE_URL,
  license: "https://www.gnu.org/licenses/agpl-3.0.html",
  programmingLanguage: ["TypeScript", "Python"],
} as const

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  // URL locale wins (set by middleware via x-pathname header on /en/* and
  // /ar/* public pages). Otherwise fall back to cookie. This keeps
  // <html lang dir> in sync with the URL on public pages while
  // preserving cookie-based behavior on dashboard/auth/share routes.
  const headersList = await headers()
  const pathname = headersList.get("x-pathname") ?? ""
  const { locale: urlLocale } = extractLocaleFromPathname(pathname)
  const cookieStore = await cookies()
  const localeCookie = cookieStore.get(LOCALE_COOKIE_NAME)
  const locale: Locale = urlLocale
    ?? ((localeCookie?.value === "ar" || localeCookie?.value === "en") ? localeCookie.value : "en")
  const dir = locale === "ar" ? "rtl" : "ltr"

  return (
    <html lang={locale} dir={dir} suppressHydrationWarning>
      <head>
        {/* Black logo is the default — works on light backgrounds (browser tab,
            Google search results card). Browsers in dark mode get the white
            variant via the media-query override. Crawlers ignore media queries
            and pick the default, so SERP gets the readable black version. */}
        <link rel="icon" href="/favicon-black.svg" type="image/svg+xml" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" media="(prefers-color-scheme: dark)" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(ORGANIZATION_JSON_LD) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(SOFTWARE_APPLICATION_JSON_LD) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(SOURCE_CODE_JSON_LD) }}
        />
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
