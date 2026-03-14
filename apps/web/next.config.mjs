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
    const securityHeaders = [
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
      { key: "X-DNS-Prefetch-Control", value: "on" },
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
