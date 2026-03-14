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
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
