import { withSentryConfig } from "@sentry/nextjs";

// The public demo answers its own Supabase calls, so it needs no keys. See docs/DEMO.md.
const isDemo = process.env.DEMO_MODE === "true";
const demoEnv = {
  NEXT_PUBLIC_DEMO_MODE: String(isDemo),
  ...(isDemo && {
    NEXT_PUBLIC_SUPABASE_URL: `${process.env.NEXT_PUBLIC_APP_URL ?? "http://127.0.0.1:3000"}/demo-api`,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "demo",
  }),
};

/** @type {import('next').NextConfig} */
const nextConfig = {
  env: demoEnv,
  output: "standalone",
  outputFileTracingRoot: process.env.NEXT_OUTPUT_FILE_TRACING_ROOT || undefined,
  transpilePackages: ["@workspace/ui"],
  // NEXT_PUBLIC_APP_URL and Supabase auth use 127.0.0.1 locally. Next.js only
  // trusts localhost in dev, and without this the pages load but never hydrate.
  allowedDevOrigins: ["127.0.0.1"],
  typescript: {
    // The in-build `tsc` pass OOM-kills the GitHub Actions runner during
    // Docker build. We type-check via `pnpm typecheck` outside the image
    // (locally + CI), so skipping it here is safe and saves memory.
    ignoreBuildErrors: true,
  },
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
      {
        // DiceBear fallback avatars
        protocol: "https",
        hostname: "api.dicebear.com",
        pathname: "/**",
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
    const isProd = process.env.NODE_ENV === "production";
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
    const posthogUrl = "https://us.i.posthog.com";
    const sentryUrl = "https://*.ingest.us.sentry.io";
    // Google Analytics — only loaded when NEXT_PUBLIC_GA_MEASUREMENT_ID is set
    const gaEnabled = Boolean(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID);
    const gaScript = gaEnabled ? " https://www.googletagmanager.com" : "";
    const gaImg = gaEnabled ? " https://www.google-analytics.com https://www.googletagmanager.com" : "";
    const gaConnect = gaEnabled ? " https://www.google-analytics.com https://*.analytics.google.com https://*.g.doubleclick.net" : "";
    // Dev-only: allow localhost websockets/HTTP for HMR + local Supabase + LiteLLM dashboards
    const devConnect = isProd ? "" : " ws://localhost:* ws://127.0.0.1:* http://localhost:* http://127.0.0.1:*";
    const cspDirectives = [
      "default-src 'self'",
      // scripts: self + inline + PostHog + Sentry + GA (if enabled).
      // 'unsafe-eval' (JS eval / new Function) is only needed by React + HMR in
      // DEV — React never uses eval in production. In prod we downgrade to
      // 'wasm-unsafe-eval', which still allows WebAssembly compilation (DICOM
      // codecs / OHIF, image libs) but blocks JS eval — a meaningful XSS
      // hardening. ('unsafe-inline' remains until a per-request nonce is wired
      // through middleware; the static headers() here cannot mint nonces.)
      `script-src 'self' 'unsafe-inline' ${isProd ? "'wasm-unsafe-eval'" : "'unsafe-eval'"} ${posthogUrl} ${sentryUrl}${gaScript}`,
      // styles: self + inline (Tailwind/shadcn requires it)
      "style-src 'self' 'unsafe-inline'",
      // images: self + data URIs + blob + Supabase storage + DiceBear avatars + Carto basemap tiles (access map) + GA tracking pixel (if enabled)
      `img-src 'self' data: blob: ${supabaseUrl} https://*.supabase.co https://api.dicebear.com https://*.basemaps.cartocdn.com https://basemaps.cartocdn.com${gaImg}`,
      // fonts
      "font-src 'self' data:",
      // connections: self + Supabase + PostHog + Sentry + Carto (basemap style.json + glyphs) + LiveKit Cloud (signal + region + TURN/ICE) + GA (if enabled, + localhost only in dev)
      `connect-src 'self' ${supabaseUrl} wss://*.supabase.co https://*.supabase.co ${posthogUrl} ${sentryUrl} https://*.basemaps.cartocdn.com https://basemaps.cartocdn.com wss://*.livekit.cloud https://*.livekit.cloud${gaConnect}${devConnect}`,
      // media: self + blob (voice notes, DICOM)
      `media-src 'self' blob: ${supabaseUrl}`,
      // frames: self (OHIF viewer) + Supabase Storage (PDF previews) + Whop checkout embed
      `frame-src 'self' ${supabaseUrl} https://*.supabase.co https://*.whop.com https://whop.com https://*.sandbox.whop.com`,
      // objects: none
      "object-src 'none'",
      // base URI
      "base-uri 'self'",
      // form actions
      "form-action 'self'",
      // frame ancestors (matches X-Frame-Options SAMEORIGIN)
      "frame-ancestors 'self'",
      // workers: MapLibre creates its tile-decoding worker from a blob: URL,
      // and the falls-through chain (worker-src → child-src → default-src
      // 'self') doesn't allow blob:. Without this the map renders but tiles
      // never decode (black canvas with DOM markers floating on top).
      "worker-src 'self' blob:",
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
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,

  // Tie this build to a release (the git commit SHA, passed as SENTRY_RELEASE
  // from CI). The plugin uploads source maps under this release AND injects it
  // into the client/server runtime, so every event is attributed to the deploy
  // it came from — which is what makes "Resolve in next release" and automatic
  // regression detection work. Falls back to git auto-detection when unset
  // (e.g. local builds).
  release: { name: process.env.SENTRY_RELEASE || undefined },

  // Upload wider set of client files for better stack traces
  widenClientFileUpload: true,

  // Route browser requests to Sentry through a Next.js rewrite to avoid ad blockers
  tunnelRoute: "/monitoring",

  // Only log source map upload info in CI
  silent: !process.env.CI,
})
