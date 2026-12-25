import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // They make PDFs and pictures from the files in assets, with programs that cannot be bundled.
  serverExternalPackages: ["@myriaddreamin/typst-ts-node-compiler", "@resvg/resvg-js"],
  outputFileTracingIncludes: {
    "/api/download": ["./assets/**/*"],
    "/api/picture": ["./assets/fonts/**/*"],
  },
  async headers() {
    // The code canvas runs learners' code in a sandboxed frame with no origin of its own
    // (public/canvas/sandbox.html). It needs these files with CORS allowed.
    const shared = [{ key: "Access-Control-Allow-Origin", value: "*" }];
    return [
      {
        source: "/pyodide/:file*",
        // The path has the version in it (scripts/copy-pyodide.mjs), so the files never change.
        headers: [
          ...shared,
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
        ],
      },
      { source: "/canvas/:file*", headers: shared },
      {
        source: "/canvas/sandbox.html",
        headers: [
          {
            key: "Content-Security-Policy",
            // Code may fetch only from this site, and the page may be framed only by it.
            value: [
              "default-src 'none'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob:",
              "worker-src blob:",
              "connect-src 'self'",
              "frame-ancestors 'self'",
            ].join("; "),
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
