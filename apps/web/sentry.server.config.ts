import * as Sentry from "@sentry/nextjs";

Sentry.init({
  // Error tracking is off unless this is set.
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

  sendDefaultPii: true,

  // Performance monitoring — 100% in dev, 10% in production
  tracesSampleRate: process.env.NODE_ENV === "development" ? 1.0 : 0.1,

  // Include local variables in stack traces
  includeLocalVariables: true,

  // Structured logging
  enableLogs: true,
});
