// pnpm uzor:zivo <opis.zivo.json> [--lazni] [--url http://...]
// pnpm uzor:stanja <opis.zivo.json> [--url http://...]
// Upute: scripts/uzor-zivo/README.md
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { greskeOpisa } from "./pravila.mjs";

const [provjera, ...ostalo] = process.argv.slice(2);
const kraj = (poruka) => { console.error(poruka); process.exit(2); };
let putanja, url = process.env.UZOR_URL, lazni = provjera === "stanja";
for (let i = 0; i < ostalo.length; i += 1) {
  if (ostalo[i] === "--lazni") lazni = true;
  else if (ostalo[i] === "--url") { url = ostalo[i += 1]; if (!url) kraj("--url traži adresu"); }
  else if (ostalo[i].startsWith("--") || putanja) kraj(`nepoznat argument: ${ostalo[i]}`);
  else putanja = ostalo[i];
}
if (!["zivo", "stanja"].includes(provjera) || !putanja) kraj("Uporaba: pnpm uzor:zivo|uzor:stanja <opis.zivo.json> [--lazni] [--url http://...]");
if (url && !lazni) kraj("--url vrijedi samo uz --lazni; adresu stoga određuje STOG_EDGE_PORT");
const opis = resolve(process.env.INIT_CWD ?? process.cwd(), putanja);
let greske;
try { greske = greskeOpisa(JSON.parse(readFileSync(opis, "utf8"))); } catch (e) { kraj(`${putanja}: ${e.message}`); }
if (greske.length > 0) kraj(`${putanja}: opis nije ispravan\n${greske.map((g) => `  - ${g}`).join("\n")}`);
const mapa = dirname(fileURLToPath(import.meta.url));
const { status } = spawnSync(process.execPath, [createRequire(import.meta.url).resolve("@playwright/test/cli"), "test", "--config", join(mapa, "playwright.config.ts")], {
  stdio: "inherit", cwd: join(mapa, "..", ".."),
  env: { ...process.env, UZOR_PROVJERA: provjera, UZOR_OPIS: opis, UZOR_POSLUZITELJ: lazni ? "lazni" : "stog", ...(url ? { UZOR_URL: url } : {}) },
});
process.exit(status ?? 1);
