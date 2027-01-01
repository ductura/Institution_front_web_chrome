import {profileStudyPlugin} from './profile-plugin.mjs'
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { copiedFrontAliases } from "../../src/components/vitest.alias.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const app = resolve(root, "packages/app");
const { values } = parseArgs({ options: { out: { type: "string", default: "dist/web124" } } });
const outDir = resolve(values.out);
const revision = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
const { build } = await import(pathToFileURL(createRequire(resolve(root, "catalog/package.json")).resolve("vite")).href);
const pages = readdirSync(resolve(app, "app/(host)"), { recursive: true })
  .map(file => file.replaceAll("\\", "/"))
  .filter(file => file.endsWith("/page.tsx") && !file.includes("[...") && !file.startsWith("fakultet/[institution]/"))
  .sort();
const entries = pages.map(file => ["/" + file.slice(0, -9), "../app/(host)/" + file]);
entries.push(["/ogledni-rad", "../app/ogledni-rad/page.tsx"], ["/dodatak-word", "../../dodatak-word/src/OknoWord.tsx"]);
const routes = entries.map(([path]) => path);
if (routes.length < 156 || !routes.includes("/student/moji-zadaci")) throw new Error("Incomplete WEB routes");
const states = { full: "puno", loading: "ucitavanje", empty: "prazno", error: "greska", long: "dugi-tekst", prototip: "prototip", stopped: "puno", noMentor: "puno" };

// Keep only the response examples used by the VIZ test server.
const read = name => JSON.parse(readFileSync(resolve(root, "src/client/" + name + ".generated.json"), "utf8"));
const contract = Object.fromEntries(Object.entries(read("migration-contracts")).map(([id, { method, path, responses }]) =>
  [id, { method, path, responses: responses?.[204] ? { 204: true } : {} }]));
const vectors = read("migration-contract-vectors").filter(v => v.response?.status >= 200 && v.response.status < 300)
  .map(({ route, name, response }) => ({ route, name, response }));

const temp = mkdtempSync(resolve(app, ".design-studio-"));
const put = (file, data) => writeFileSync(resolve(temp, file), data);
try {
  for (const file of ["view.html", "entry.jsx", "navigation.js", "script.js", "preview.js"]) {
    copyFileSync(new URL(file, import.meta.url), resolve(temp, file));
  }
  put("fixtures.json", JSON.stringify({ contract, vectors, states }));
  put("registry.js", "export default new Map([\n" + entries.map(([path, file]) =>
    "[" + JSON.stringify(path) + ",()=>import(" + JSON.stringify(file) + ")]").join(",\n") + "]);");
  await build({
    plugins:[profileStudyPlugin()], root: temp, configFile: false, publicDir: false, base: "/web124/", envDir: false,
    resolve: { dedupe: ["react", "react-dom"], alias: [
      { find: "next/navigation", replacement: resolve(temp, "navigation.js") },
      { find: "next/script", replacement: resolve(temp, "script.js") },
      ...copiedFrontAliases,
    ] },
    oxc: { jsx: { runtime: "automatic" } },
    build: {
      outDir, emptyOutDir: false, assetsDir: "full", reportCompressedSize: false, cssCodeSplit: false,
      target: "es2022", chunkSizeWarningLimit: 16000,
      rolldownOptions: {
        input: resolve(temp, "view.html"), output: { codeSplitting: false },
        onwarn(warning, warn) { if (warning.code !== "MODULE_LEVEL_DIRECTIVE") warn(warning); },
      },
    },
  });
  // Preserve the dictionary attribution alongside the standalone WEB preview.
  copyFileSync(resolve(root, "packages/lekta/dict/DICTIONARY-LICENSE.txt"), resolve(outDir, "DICTIONARY-LICENSE.txt"));
  writeFileSync(resolve(outDir, "full.json"), JSON.stringify({ revision, routes, fullStates: Object.keys(states) }, null, 2));
  console.log(revision, routes.length, "WEB routes");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
