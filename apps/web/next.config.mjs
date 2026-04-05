import { withSentryConfig } from "@sentry/nextjs";

/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@workspace/ui"],
  experimental: {
    serverActions: {
      bodySizeLimit: "25mb",
    },
    optimizePackageImports: [
      "@tabler/icons-react",
      "lucide-react",
      "recharts",
      "date-fns",
      "framer-motion",
      "@radix-ui/react-icons",
    ],
  },
  // External packages for server-side (not bundled by webpack/turbopack)
  serverExternalPackages: ["tesseract.js", "pdf-parse", "archiver"],
  images: {
    remotePatterns: [
      {
        protocol: "http",
        hostname: "127.0.0.1",
        port: "54321",
        pathname: "/storage/v1/object/**",
      },
      {
        protocol: "http",
        hostname: "localhost",
        port: "54321",
        pathname: "/storage/v1/object/**",
      },
      {
        // Production Supabase storage
        protocol: "https",
        hostname: "*.supabase.co",
        pathname: "/storage/v1/object/**",
      },
    ],
  },
  // Serve OHIF Viewer as a SPA under /ohif/
  async rewrites() {
    return [
      {
        source: "/ohif/:path*",
        destination: "/ohif/index.html",
      },
    ];
  },
  async headers() {
    // Build CSP directives
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
    const posthogUrl = "https://us.i.posthog.com";
    const sentryUrl = "https://*.ingest.us.sentry.io";
    const cspDirectives = [
      "default-src 'self'",
      // scripts: self + inline (Next.js requires it) + PostHog + Sentry
      `script-src 'self' 'unsafe-inline' 'unsafe-eval' ${posthogUrl} ${sentryUrl}`,
      // styles: self + inline (Tailwind/shadcn requires it)
      "style-src 'self' 'unsafe-inline'",
      // images: self + data URIs + blob + Supabase storage
      `img-src 'self' data: blob: ${supabaseUrl} https://*.supabase.co`,
      // fonts
      "font-src 'self' data:",
      // connections: self + Supabase + PostHog + Sentry + LiteLLM (dev)
      `connect-src 'self' ${supabaseUrl} wss://*.supabase.co https://*.supabase.co ${posthogUrl} ${sentryUrl} ws://localhost:* http://localhost:*`,
      // media: self + blob (voice notes, DICOM)
      `media-src 'self' blob: ${supabaseUrl}`,
      // frames: self (OHIF viewer) + Whop checkout embed
      "frame-src 'self' https://*.whop.com https://whop.com https://*.sandbox.whop.com",
      // objects: none
      "object-src 'none'",
      // base URI
      "base-uri 'self'",
      // form actions
      "form-action 'self'",
      // frame ancestors (matches X-Frame-Options SAMEORIGIN)
      "frame-ancestors 'self'",
    ];

    const securityHeaders = [
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
      { key: "X-DNS-Prefetch-Control", value: "on" },
      { key: "Content-Security-Policy", value: cspDirectives.join("; ") },
    ];

    // Add HSTS only in production
    if (process.env.NODE_ENV === "production") {
      securityHeaders.push({
        key: "Strict-Transport-Security",
        value: "max-age=31536000; includeSubDomains",
      });
    }

    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        // OHIF config: no caching so patches always apply
        source: "/ohif/app-config.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ];
  },
}

export default withSentryConfig(nextConfig, {
  org: "azeez-saas",
  project: "halaty",
  authToken: process.env.SENTRY_AUTH_TOKEN,

  // Upload wider set of client files for better stack traces
  widenClientFileUpload: true,

  // Route browser requests to Sentry through a Next.js rewrite to avoid ad blockers
  tunnelRoute: "/monitoring",

  // Only log source map upload info in CI
  silent: !process.env.CI,
})
