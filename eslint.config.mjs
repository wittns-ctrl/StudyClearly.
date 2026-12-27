import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // The Python runtime, copied from node_modules by scripts/copy-pyodide.mjs.
    "public/pyodide/**",
    // The phone app's native projects, made by Expo.
    "mobile/android/**",
    "mobile/ios/**",
    "mobile/.expo/**",
    // The finished desktop app.
    "desktop/dist/**",
    "desktop/release/**",
  ]),
]);

export default eslintConfig;
