import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Next.js replaces this package when it builds; outside Next.js it only throws.
      "server-only": fileURLToPath(new URL("./tests/empty.ts", import.meta.url)),
    },
  },
  test: { include: ["src/**/*.test.ts", "tests/**/*.test.ts", "mobile/src/**/*.test.ts"] },
});
