import { defineConfig } from "vitest/config";

import { copiedFrontAliases } from "../components/vitest.alias";
import { CONTRACT_DATA_INLINE, contractData } from "../components/vitest.contract-data";

// The code ported from Ductus 0cdb0f1 (the evidence modules, the editor-core
// files they reach and the editor's evidence session they type against)
// imports through the Ductus "@/" alias. The runtime twin of the "paths" in
// tsconfig.json is the one src/components already uses, so both read "@/"
// the same way. One copy of dexie and fake-indexeddb, the client's own, also
// for editor-core's journal under these tests.
//
// One copy of ProseMirror as well: editor-core (the workspace install) and this
// package's own install each carry a prosemirror-model, and a Transform from
// one with a schema from the other cannot split a block ("Can not convert <>
// to a Fragment"). The "@tiptap/pm" imports here are pinned to editor-core's.
const editorCorePm = decodeURIComponent(new URL("../../packages/editor-core/node_modules/@tiptap/pm", import.meta.url).pathname);

export default defineConfig({
  plugins: [contractData()],
  resolve: {
    alias: [{ find: /^@tiptap\/pm(?=\/|$)/, replacement: editorCorePm }, ...copiedFrontAliases],
    dedupe: ["dexie", "fake-indexeddb"],
  },
  test: {
    environment: "node",
    server: { deps: { inline: CONTRACT_DATA_INLINE } },
    // ZEL-WEB-VITEST-CACHE-ENOENT: Vitest keeps one transformed-module cache for the whole pnpm workspace
    // (node_modules/.vitest-cache at its root) and clears it whenever the lockfile hash it finds differs from the
    // one stored there. This package has its own install and lockfile, so its run found another hash and cleared
    // the shared cache while editor-core and ui, started by the same `pnpm -r run test`, were reading it: a test
    // file then failed to load with ENOENT. Its own cache, inside its own install, ends the race.
    fsModuleCachePath: "node_modules/.vitest-cache",
  },
});
