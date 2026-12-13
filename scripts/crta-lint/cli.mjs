// pnpm crta:lint [--sve] [--osnovica]
//   (bez zastavica)  pada (izlaz 1) samo na NOVE nalaze u odnosu na iznimke.json
//   --sve            ispisuje i dopuštene nalaze
//   --osnovica       ispisuje nalaze po datoteci (pomoć pri pisanju iznimke.json)
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { lintRepo, noviNalazi, provjeriIznimke, zastarjeleIznimke, redak } from "./lint.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const korijen = join(here, "..", "..");
const args = new Set(process.argv.slice(2));
const iznimke = JSON.parse(readFileSync(join(here, "iznimke.json"), "utf8"));
const nalazi = lintRepo(korijen);

if (args.has("--osnovica")) {
  const po = new Map();
  for (const n of nalazi) po.set(n.datoteka, (po.get(n.datoteka) ?? 0) + 1);
  for (const [d, b] of po) console.log(`${b}\t${d}`);
  process.exit(0);
}

const greske = provjeriIznimke(iznimke);
const novi = noviNalazi(nalazi, iznimke);
if (args.has("--sve")) for (const n of nalazi) console.log(redak(n));
for (const g of greske) console.error(`crta-lint: ${g}`);
for (const n of novi) console.log(redak(n));
for (const z of zastarjeleIznimke(nalazi, iznimke)) {
  console.log(`crta-lint: iznimka za ${z.datoteka} je veća od stanja (${z.broj}); smanji je ili ukloni.`);
}
if (novi.length > 0 || greske.length > 0) {
  console.error(`crta-lint: ${novi.length} novih nalaza. Kartice i citati nemaju obojenu ni debelu lijevu crtu (border-left / border-inline-start); koristi puni obrub, pozadinu ili ikonu. Iznimka se ne dodaje da bi se nalaz prešutio.`);
  process.exit(1);
}
console.log(`crta-lint: nema novih nalaza (dopuštenih iznimkom: ${nalazi.length})`);
