import { fileURLToPath } from "node:url";

// This loopback server is used only by the Playwright editor fixture.
export default {
  root: fileURLToPath(new URL("./", import.meta.url)),
  oxc: { jsx: { runtime: "automatic" } },
  resolve: { alias: {
    "@/editor": fileURLToPath(new URL("../../../../../packages/editor-core/src/editor", import.meta.url)),
    "@/client": fileURLToPath(new URL("../../../../client", import.meta.url)),
    "@/domain/document": fileURLToPath(new URL("../../../../../packages/editor-core/src/document/document", import.meta.url)),
    "@/domain/sync": fileURLToPath(new URL("../../../../../packages/editor-core/src/sync", import.meta.url)),
    "@/lib/i18n": fileURLToPath(new URL("../../../../lib/i18n", import.meta.url)),
  } },
  server: { host: "127.0.0.1", port: 5306, strictPort: true,
    fs: { allow: [fileURLToPath(new URL("../../../../../", import.meta.url))] } },
};
