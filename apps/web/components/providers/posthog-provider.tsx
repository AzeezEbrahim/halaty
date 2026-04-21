"use client"

import { useEffect } from "react"
import posthog from "posthog-js"
import { PostHogProvider as PHProvider, usePostHog } from "posthog-js/react"

export function PostHogProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_POSTHOG_KEY
    const host = process.env.NEXT_PUBLIC_POSTHOG_HOST

    if (!key) return

    const init = () => {
      posthog.init(key, {
      api_host: host || "https://us.i.posthog.com",
      defaults: "2026-01-30",
      person_profiles: "identified_only",
      persistence: "localStorage+cookie",
      before_send: (event) => {
        if (!event) return event
        // Redact share tokens from URLs — medical data protection
        const redactToken = (url: string | undefined) => {
          if (!url) return url
          return url.replace(/\/share\/[A-Za-z0-9_-]+/g, "/share/[redacted]")
        }
        if (event.properties) {
          event.properties.$current_url = redactToken(event.properties.$current_url)
          event.properties.$pathname = redactToken(event.properties.$pathname)
          event.properties.$referrer = redactToken(event.properties.$referrer)
          event.properties.$initial_referrer = redactToken(event.properties.$initial_referrer)
          event.properties.$initial_current_url = redactToken(event.properties.$initial_current_url)
          event.properties.$initial_pathname = redactToken(event.properties.$initial_pathname)
          if (event.properties.$prev_pageview_pathname) {
            event.properties.$prev_pageview_pathname = redactToken(event.properties.$prev_pageview_pathname)
          }
          // Redact autocapture element attributes that may contain share URLs
          if (event.properties.$elements) {
            for (const el of event.properties.$elements) {
              if (el.$el_text) el.$el_text = redactToken(el.$el_text)
              if (el.attr__href) el.attr__href = redactToken(el.attr__href)
            }
          }
        }
        return event
      },
    })

      // Tag every event with the environment for filtering
      posthog.register({ environment: process.env.NODE_ENV })
    }

    // Defer initialization until browser is idle
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(init, { timeout: 4000 })
      return () => window.cancelIdleCallback(id)
    }
    const id = setTimeout(init, 200)
    return () => clearTimeout(id)
  }, [])

  return <PHProvider client={posthog}>{children}</PHProvider>
}

interface PostHogIdentifyProps {
  userId: string
  email: string
  tier: string
  language?: string
  createdAt?: string
}

export function PostHogIdentify({
  userId,
  email,
  tier,
  language,
  createdAt,
}: PostHogIdentifyProps) {
  const ph = usePostHog()

  useEffect(() => {
    if (!ph || !userId) return

    ph.identify(userId, {
      email,
      tier,
      language,
      created_at: createdAt,
    })
  }, [ph, userId, email, tier, language, createdAt])

  return null
}
