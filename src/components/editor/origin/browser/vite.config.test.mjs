import { fileURLToPath } from "node:url";

// Loopback server for the origin fixture only (Playwright, real Chromium input).
const at = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const core = at("../../../../../packages/editor-core/src/");
export default {
  root: at("./"),
  oxc: { jsx: { runtime: "automatic" } },
  resolve: { alias: [
    { find: /^@\/editor(?=\/|$)/, replacement: `${core}editor` },
    { find: /^@\/domain\/json$/, replacement: `${core}document/json` },
    { find: /^@\/domain\/(document|citation|collaboration|diff|text|forensics)(?=\/|$)/, replacement: `${core}document/$1` },
    { find: /^@\/domain\/sync(?=\/|$)/, replacement: `${core}sync` },
    { find: /^@\//, replacement: at("../../../../") },
  ] },
  server: { host: "127.0.0.1", port: 5311, strictPort: true, fs: { allow: [at("../../../../../")] } },
};
