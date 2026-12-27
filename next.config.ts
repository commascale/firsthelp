import type { NextConfig } from "next";

function buildCspHeader(allowHttpsEmbed = false): string {
  const connectSources = ["'self'"];
  const backendUrl = process.env.AMPLIFY_BACKEND_URL;
  if (backendUrl) {
    try {
      connectSources.push(new URL(backendUrl).origin);
    } catch {
      // Ignore malformed env at local build
    }
  } else {
    connectSources.push("https://*.backend.amplify.app", "http://localhost:*");
  }

  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    allowHttpsEmbed ? "frame-ancestors https: http://localhost:*" : "frame-ancestors 'none'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https://*.tile.openstreetmap.org",
    "font-src 'self' data:",
    `connect-src ${connectSources.join(" ")}`,
    "form-action 'self'",
    "upgrade-insecure-requests",
  ].join("; ");
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  env: {
    AMPLIFY_BACKEND_URL: process.env.AMPLIFY_BACKEND_URL,
    AMPLIFY_BACKEND_PUBLISHABLE_KEY: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
  },
  async headers() {
    return [
      {
        source: "/((?!embed).*)",
        headers: [
          { key: "Content-Security-Policy", value: buildCspHeader(false) },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
        ],
      },
      {
        source: "/embed",
        headers: [
          { key: "Content-Security-Policy", value: buildCspHeader(true) },
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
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
