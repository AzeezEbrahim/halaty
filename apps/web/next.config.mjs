/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@workspace/ui"],
  // External packages for server-side (not bundled by webpack/turbopack)
  serverExternalPackages: ["tesseract.js", "pdf-parse"],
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
  // Turbopack config (Next.js 16 default)
  turbopack: {
    resolveAlias: {
      // Polyfill Node.js modules for browser
      fs: { browser: "./node_modules/next/dist/compiled/empty" },
      path: { browser: "path-browserify" },
    },
  },
  // Webpack fallback for dev/older builds
  webpack: (config, { isServer }) => {
    // Required for Cornerstone3D WASM files
    config.resolve.fallback = { ...config.resolve.fallback, fs: false };

    // Handle WASM files for cornerstone codecs
    // Use asset/resource to emit WASM files to the output directory
    config.module.rules.push({
      test: /\.wasm$/,
      type: "asset/resource",
      generator: {
        filename: "static/wasm/[hash][ext]",
      },
    });

    // Enable WASM experimental features
    config.experiments = {
      ...config.experiments,
      asyncWebAssembly: true,
    };

    // Don't externalize cornerstone codec packages on client
    if (!isServer) {
      // Ensure proper resolution of codec packages
      config.resolve.alias = {
        ...config.resolve.alias,
      };

      // Configure output for WASM files
      config.output = {
        ...config.output,
        webassemblyModuleFilename: "static/wasm/[hash].wasm",
      };
    }

    return config;
  },
}

export default nextConfig
