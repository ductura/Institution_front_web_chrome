// node scripts/css-uzora/cli.mjs [--provjeri]
//   (bez zastavica)  složi ograničeni stil za svaki *.uzor.json
//   --provjeri       ništa ne piše; pada ako je izvornik mijenjan ili izlaz nije svjež
// Upute i primjer opisa: scripts/css-uzora/README.md
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { nadjiOpise, slozi } from "./uzorci.mjs";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const samoProvjera = process.argv.includes("--provjeri");
let pada = false;
for (const opis of nadjiOpise(repo)) {
  const ime = relative(repo, opis).replaceAll("\\", "/");
  const { greske, izlaz, tekst } = slozi(repo, opis);
  if (greske.length === 0 && samoProvjera && (!existsSync(izlaz) || readFileSync(izlaz, "utf8") !== tekst)) greske.push("izlaz nije svjež; pokreni node scripts/css-uzora/cli.mjs");
  for (const g of greske) console.error(`css-uzora: ${ime}: ${g}`);
  if (greske.length > 0) { pada = true; continue; }
  if (!samoProvjera) writeFileSync(izlaz, tekst);
  console.log(`css-uzora: ${ime} ${samoProvjera ? "u redu" : "složen"}`);
}
process.exit(pada ? 1 : 0);
