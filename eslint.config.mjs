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
    // Tool/skill scripts — not project source
    ".claude/**",
    ".github/skills/**",
    // Service worker + chunks générés au build par Serwist — pas du code source
    "public/sw.js",
    "public/sw*-worker-*.js",
  ]),
]);

export default eslintConfig;
