import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    serverActions: {
      // Reports can carry a few screenshots. Browsers shrink them before
      // sending (see src/components/image-picker.tsx), so this is a backstop.
      bodySizeLimit: "8mb",
    },
  },
  async redirects() {
    return [
      { source: "/find-team", destination: "/free-agents", permanent: true },
      { source: "/games/:game/:ladder/find-team", destination: "/games/:game/:ladder/free-agents", permanent: true },
      { source: "/clans/new", destination: "/teams/new", permanent: true },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
