import { defineConfig } from "vitest/config";

import { copiedFrontAliases } from "../src/components/vitest.alias.ts";

// Static build of the catalogue; no server calls, fonts are bundled files.
export default defineConfig({
  base: "./",
  oxc: { jsx: { runtime: "automatic" } },
  // Screens that read the Next router get a router that stays put (src/next-navigation.ts); the code copied from Ductus keeps its "@/" paths.
  resolve: { alias: [{ find: "next/navigation", replacement: "/src/next-navigation.ts" }, ...copiedFrontAliases] },
  test: { include: ["src/**/*.test.ts"] },
});
