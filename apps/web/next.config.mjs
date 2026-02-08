/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@workspace/ui"],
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
  // Prevent browser caching of OHIF config (so patches like the fetch interceptor always apply)
  async headers() {
    return [
      {
        source: "/ohif/app-config.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ];
  },
}

export default nextConfig
