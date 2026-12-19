import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Never use Vercel Image Optimization: the loader picks a TMDB CDN size.
    loader: "custom",
    loaderFile: "./lib/imageLoader.ts",
    // Match the widths TMDB serves so srcset candidates map 1:1 to real files.
    imageSizes: [92, 154, 185, 342],
    deviceSizes: [500, 780],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "image.tmdb.org",
        pathname: "/t/p/**",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Service-Worker-Allowed", value: "/" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ];
  },
};

export default nextConfig;
