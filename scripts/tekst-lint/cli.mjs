// pnpm tekst:lint [--osnovica] [--sve] [--brojke]
//   (bez zastavica)  pada (izlaz 1) samo na NOVE nalaze u odnosu na postojece.json
//   --osnovica       ponovno zapisuje postojece.json iz trenutnog stanja
//   --sve            ispisuje i postojeće nalaze
//   --brojke         ispisuje broj nalaza po pravilu
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { lintRepo, napraviOsnovicu, noviNalazi, redak, brojPoPravilu } from "./lint.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const korijen = join(here, "..", "..");
const args = new Set(process.argv.slice(2));
const rjecnik = JSON.parse(readFileSync(join(here, "rjecnik.json"), "utf8"));
const osnovicaPut = join(here, "postojece.json");

const nalazi = lintRepo(korijen, rjecnik);

if (args.has("--osnovica")) {
  const osnovica = napraviOsnovicu(nalazi);
  writeFileSync(osnovicaPut, JSON.stringify(osnovica, null, 2) + "\n");
  console.log(`postojece.json: ${osnovica.length} unosa, ${nalazi.length} nalaza`);
  process.exit(0);
}

let osnovica = [];
try { osnovica = JSON.parse(readFileSync(osnovicaPut, "utf8")); } catch { /* nema osnovice: svi nalazi su novi */ }
const novi = noviNalazi(nalazi, osnovica);

if (args.has("--sve")) for (const n of nalazi) console.log(redak(n));
if (args.has("--brojke")) {
  for (const [p, b] of Object.entries(brojPoPravilu(nalazi)).sort()) console.log(`${p}: ${b}`);
}
for (const n of novi) console.log(redak(n));
const stari = nalazi.length - novi.length;
if (novi.length > 0) {
  console.error(`tekst-lint: ${novi.length} novih nalaza (postojećih u osnovici: ${stari}). Popravi tekst; osnovica se ne proširuje da bi se nalaz prešutio.`);
  process.exit(1);
}
console.log(`tekst-lint: nema novih nalaza (postojećih u osnovici: ${stari})`);
