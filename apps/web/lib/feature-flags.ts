import { usePostHog } from "posthog-js/react"

export function useFeatureFlag(flag: string): boolean {
  const posthog = usePostHog()
  return posthog?.isFeatureEnabled(flag) ?? false
}
