import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async redirects() {
    // The old /video skill page now lives in the Video aisle, which explains every video skill.
    return [{ source: "/skills/video", destination: "/aisles/video", permanent: true }];
  },
  async headers() {
    return [
      {
        // The registry is the public API for the CLI and other tools.
        source: "/registry.json",
        headers: [
          { key: "Content-Type", value: "application/json; charset=utf-8" },
          { key: "Cache-Control", value: "public, s-maxage=300, stale-while-revalidate=3600" },
          { key: "Access-Control-Allow-Origin", value: "*" },
        ],
      },
      {
        // The storm-and-iron example runs inside a sandboxed frame with no origin, so its textures and the site fonts
        // need a CORS header. These are public example assets and fonts.
        source: "/examples/storm-and-iron/:file*",
        headers: [{ key: "Access-Control-Allow-Origin", value: "*" }],
      },
      {
        source: "/_next/static/media/:file*",
        headers: [{ key: "Access-Control-Allow-Origin", value: "*" }],
      },
    ];
  },
};

export default nextConfig;
