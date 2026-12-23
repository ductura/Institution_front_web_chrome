// pnpm fakultet:lint [--sve]
//   (bez zastavica)  pada (izlaz 1) na svaki nalaz izvan iznimke.json i na iznimku koja više ne odgovara stanju
//   --sve            ispisuje i dopuštene nalaze
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { lintRepo, provjeri } from "./lint.mjs";

const nalazi = lintRepo(join(import.meta.dirname, "..", ".."));
const { greske, novi } = provjeri(nalazi, JSON.parse(readFileSync(join(import.meta.dirname, "iznimke.json"), "utf8")));
const redak = (n) => `${n.datoteka}:${n.line}  ${n.nadeno}  | ${n.tekst}`;
if (process.argv.includes("--sve")) for (const n of nalazi) console.log(redak(n));
for (const n of novi) console.error(redak(n));
for (const g of greske) console.error(`fakultet-lint: ${g}`);
if (novi.length > 0 || greske.length > 0) {
  console.error("fakultet-lint: pravilo, naziv ili stil jednog fakulteta ne upisuje se u opći kod. Uzmi ga iz podataka fakulteta (Lekta, poslužitelj); bez podatka vrijedi opće pravilo, nikad tuđe.");
  process.exit(1);
}
console.log(`fakultet-lint: nema novih nalaza (dopuštenih iznimkom: ${nalazi.length})`);
