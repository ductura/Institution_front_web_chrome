import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { copiedFrontAliases } from "../../../../src/components/vitest.alias.ts";

// Use the same Vite as the app's Vitest without relying on hoisting.
const require = createRequire(import.meta.url);
const vite = createRequire(require.resolve("vitest")).resolve("vite");
const { build } = await import(pathToFileURL(vite).href);
const teacher = process.argv[2] === "teacher";
const notifications = process.argv[2] === "notifications";
const editor = process.argv[2] === "editor";
const fixture = "../../../../src/components/editor/layout-prefs/browser/";
await build({
  configFile: false, publicDir: false, envDir: false,
  // The fixture supplies the record directly. Fail on accidental API calls
  // and keep the unused transport and contract catalogue off the device.
  plugins: [{
    name: "offline-replay",
    load(id) {
      if (teacher || notifications || editor) {
        if (id.endsWith("/client/api.ts")) return "export const createApi = () => { throw Error('Offline test'); }; export const browserTransport = createApi, goToSignIn = createApi;";
        if (teacher || notifications) return;
        if (id.endsWith("/editor/LocalDocument.tsx")) return `export * from "${fileURLToPath(new URL(fixture + "provider.ts", import.meta.url)).replaceAll("\\", "/")}";`;
        for (const panel of ["LeftPanel", "RightPanel"]) {
          if (id.endsWith("/layout-prefs/" + panel + ".tsx")) return `export const ${panel} = () => null;`;
        }
        if (id.endsWith("/editor/WorkspaceTopBar.tsx")) return `
          import { createContext } from "react";
          export const ReadingSlot = createContext(null), ReviewSlot = createContext(null), TopBarCenterSlot = createContext(null);
        `;
        return;
      }
      if (id.endsWith("/client/work-attachments.ts")) return readFileSync(new URL("./attachment.ts", import.meta.url), "utf8");
      const hooks = [
        ["/components/replay/ReplayView.tsx", "useReplay"],
        ["/teacher/n06/task-context.ts", "useTaskCrumb"],
        ["/teacher/n09/usePasteThreshold.ts", "usePasteThreshold"],
      ];
      const hook = hooks.find(([suffix]) => id.endsWith(suffix));
      if (hook) return `export function ${hook[1]}() { throw new Error("Offline test"); }`;
    },
  }],
  resolve: { alias: copiedFrontAliases, dedupe: ["react", "react-dom"] },
  define: { "process.env.NODE_ENV": '"production"' },
  build: {
    minify: true, target: "safari17", outDir: "test-results/browserstack",
    lib: { entry: fileURLToPath(new URL(teacher ? "./teacher.tsx" : notifications ? "./notifications.tsx" : editor ? "./iphone.tsx" : "./player.ts", import.meta.url)), formats: ["iife"],
      name: "DucturaTest", fileName: () => "player.js", cssFileName: "player" },
  },
});
