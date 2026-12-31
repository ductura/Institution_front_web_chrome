#!/usr/bin/env node
// The largest modules of the student editor's initial JavaScript, and the difference to a saved run (main).
//   pnpm pocetni:js --spremi main.json        on main
//   pnpm pocetni:js --usporedi main.json      on the branch
// Builds with source maps into a cleared cache and opens the editor once (the IDE-B6 test). --bez-gradnje reuses a
// build made by this script; --chromium <path> uses that browser; --top <n> sets the length of the list.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { report, sourceBytes } from "./lib.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const app = join(root, "packages/app");
const { values } = parseArgs({ options: {
  spremi: { type: "string" }, usporedi: { type: "string" }, top: { type: "string" },
  chromium: { type: "string" }, "bez-gradnje": { type: "boolean" },
} });
const env = { ...process.env, DUCTURA_INITIAL_JS: "1" };
const run = (args, cwd, extra = {}) => execFileSync("pnpm", args, { cwd, env: { ...env, ...extra }, stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1 << 26 });

if (!values["bez-gradnje"]) {
  rmSync(join(app, ".next/cache"), { recursive: true, force: true });
  run(["run", "build"], root);
}
const work = mkdtempSync(join(tmpdir(), "pocetni-js-"));
const list = join(work, "scripts.json");
const config = join(app, "pw.pocetni-js.config.ts");
const args = ["exec", "playwright", "test", "e2e/editor-initial-js.spec.ts", "--trace", "off"];
try {
  if (values.chromium) {
    const use = `launchOptions: { executablePath: ${JSON.stringify(resolve(values.chromium))} }`;
    writeFileSync(config, `import base from "./playwright.config";\nexport default { ...base, projects: base.projects?.map((p) => ({ ...p, use: { ...p.use, ${use} } })) };\n`);
    args.push("-c", config);
  }
  run(args, app, { E2E_SKIP_BUILD: "1", DUCTURA_INITIAL_JS_LIST: list });
  const now = {};
  for (const path of new Set(JSON.parse(readFileSync(list, "utf8")))) {
    const chunk = join(app, ".next", decodeURIComponent(path.slice(path.indexOf("/_next/") + "/_next/".length)));
    const code = readFileSync(chunk, "utf8");
    const comment = code.lastIndexOf("\n//# sourceMappingURL=");
    const name = comment < 0 ? null : decodeURIComponent(code.slice(comment + "\n//# sourceMappingURL=".length).trim());
    const file = name && join(dirname(chunk), name);
    const map = file && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { mappings: "", sources: [] };
    for (const [module, bytes] of sourceBytes(comment < 0 ? code : code.slice(0, comment), map)) now[module] = (now[module] ?? 0) + bytes;
  }
  const base = values.usporedi ? JSON.parse(readFileSync(values.usporedi, "utf8")) : null;
  const { largest, changed, total, difference } = report(now, base, Number(values.top ?? 25));
  const kb = (bytes) => `${(bytes / 1000).toFixed(1).padStart(8)} kB`;
  const signed = (bytes) => `${bytes > 0 ? "+" : ""}${(bytes / 1000).toFixed(1)}`.padStart(8) + " kB";
  console.log(`Početni JavaScript (nekomprimirano): ${kb(total).trim()}${difference === null ? "" : `, razlika ${signed(difference).trim()}`}`);
  for (const [module, bytes] of largest) console.log(`${kb(bytes)}  ${module}`);
  if (base) {
    console.log("\nPromjene od 1 kB naviše:");
    for (const [module, by] of changed) console.log(`${signed(by)}  ${module}`);
    if (!changed.length) console.log("  nema");
  }
  if (values.spremi) writeFileSync(values.spremi, JSON.stringify(now, null, 1));
} finally {
  rmSync(config, { force: true });
  rmSync(work, { recursive: true, force: true });
}
