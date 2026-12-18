// pnpm mrtvi-kod [--css] [--locales] [--unprovable] [--bez-knipa]
//   Fails (exit 1) on dead code (ZEL-WEB-MRTVI-KOD): first knip (knip.json: unused files, exports, types,
//   dependencies, unlisted dependencies), then what knip cannot read: unused classes of CSS modules and
//   unused keys of locales/. --bez-knipa runs only the second part.
//   --unprovable  also lists the CSS modules read through a computed key, which are not checked.
//   Scope and exceptions are in config.json; each exception names its reason.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { deadCssClasses, deadLocaleKeys, walk } from "./lint.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const config = JSON.parse(readFileSync(join(here, "config.json"), "utf8"));
const args = new Set(process.argv.slice(2));
const all = !args.has("--css") && !args.has("--locales");

let failed = false;
if (!args.has("--bez-knipa")) {
  // The Playwright configs refuse to load without these; knip only reads them, nothing is contacted.
  const env = { STAGING_URL: "https://localhost.invalid", VIZ_URL: "http://localhost:1", ...process.env };
  const knip = join(root, "node_modules", "knip", "bin", "knip.js");
  const run = spawnSync(process.execPath, [knip, "--no-progress", "--include", "files,exports,types,dependencies,unlisted"], { cwd: root, env, stdio: "inherit" });
  if (run.status !== 0) {
    console.error("\nmrtvi-kod: knip found unused code (above), or failed");
    failed = true;
  }
}

const files = walk(root);
const ignored = config.ignore.map((entry) => entry.path);
const findings = [];
if (all || args.has("--css")) {
  const css = deadCssClasses(root, files, { scope: config.css.scope, ignore: ignored });
  findings.push(...css.findings);
  if (args.has("--unprovable")) for (const { file, by } of css.unprovable) console.log(`unprovable  ${file}  (computed read in ${by})`);
}
if (all || args.has("--locales")) {
  for (const locale of config.locales.files) {
    findings.push(...deadLocaleKeys(root, files, { locale: locale.path, variable: locale.variable, localesDir: config.locales.dir, dynamic: config.locales.dynamic.map((entry) => entry.branch) }));
  }
}

for (const f of findings) console.log(`${f.kind.padEnd(11)} ${f.file}${f.line ? `:${f.line}` : ""}  ${f.name}`);
if (findings.length > 0) {
  console.error(`\nmrtvi-kod: ${findings.length} unused (remove them, or add an exception with its reason to scripts/mrtvi-kod/config.json)`);
  failed = true;
} else console.log("mrtvi-kod: no unused CSS module class or locale key");
if (failed) process.exit(1);
