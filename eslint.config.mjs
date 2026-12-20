// eslint-config-next 16 ships native flat configs; the starter's FlatCompat wrapper
// (written for eslint-config-next 15) crashes with it, so this uses the Next 16 format.
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", ".data/**"]),
]);
