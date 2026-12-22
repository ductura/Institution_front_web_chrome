import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const loader = require.resolve("../packages/app/loaders/contract-data.cjs");
const { compact } = require(loader) as { compact(source: unknown): unknown };
// Vitest keys its module cache by the plugin names, so the name carries the loader's hash: a changed loader is never read from the cache.
const loaderHash = createHash("sha256").update(readFileSync(loader)).digest("hex").slice(0, 12);

/** Vitest reads a file of node_modules with Node, past every plugin, unless it is listed in `server.deps.inline`. */
export const CONTRACT_DATA_INLINE = [/@ductura\/contracts\/openapi\/v1\.json/];

/**
 * An imported contract JSON file holds in unit tests only what the web build ships (packages/app/next.config.ts),
 * so code that reads a part the build leaves out fails its test and not the user's page. A test that needs the whole
 * source reads the file itself.
 */
export function contractData(): { name: string; enforce: "pre"; load(id: string): string | null } {
  return {
    name: `contract-data-of-the-build:${loaderHash}`,
    enforce: "pre",
    load(id: string) {
      const file = id.split("?")[0] ?? id;
      if (!/(?:@ductura\/contracts\/openapi\/v1|\/src\/client\/migration-contracts\.generated)\.json$/.test(file.replaceAll("\\", "/"))) return null;
      return JSON.stringify(compact(JSON.parse(readFileSync(file, "utf8"))));
    },
  };
}
