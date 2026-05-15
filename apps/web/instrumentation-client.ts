import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: "https://fd6a35cabc0037dcc60489075416f755@o4510054499090432.ingest.us.sentry.io/4511044108025856",

  sendDefaultPii: true,

  // Performance monitoring — 100% in dev, 10% in production
  tracesSampleRate: process.env.NODE_ENV === "development" ? 1.0 : 0.1,

  // Session replay — capture 10% of sessions, 100% on error
  replaysSessionSampleRate: 0.1,
  replaysOnErrorSampleRate: 1.0,

  // Structured logging
  enableLogs: true,

  integrations: [
    Sentry.replayIntegration(),
  ],

  // Filter noise from browser extensions / Cloudflare-injected scripts that
  // run in the page context but aren't from our bundle. These references
  // (CONFIG global, updateGapFiller/updateFooterPositions helpers) do not
  // exist anywhere in our source — they come from third-party injected
  // scripts. Suppressing them stops false-positive production alerts.
  ignoreErrors: [
    /Can't find variable: CONFIG/i,
    /CONFIG is not defined/i,
    /updateGapFiller/i,
    /updateFooterPositions/i,
  ],
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
