"use client"

import * as React from "react"
import { ThemeProvider as NextThemesProvider } from "next-themes"
import { LocaleProvider } from "@/components/providers/locale-provider"
import { PostHogProvider } from "@/components/providers/posthog-provider"
import type { Locale } from "@/lib/i18n/config"

interface ProvidersProps {
  children: React.ReactNode
  initialLocale?: Locale
}

export function Providers({ children, initialLocale }: ProvidersProps) {
  return (
    <PostHogProvider>
      <LocaleProvider initialLocale={initialLocale}>
        <NextThemesProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
          enableColorScheme
        >
          {children}
        </NextThemesProvider>
      </LocaleProvider>
    </PostHogProvider>
  )
}
