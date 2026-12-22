// Opisi kopiranih uzora (*.uzor.json): provjera izvornika i slaganje ograničenog stila.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, relative } from "node:path";

import { ogradi } from "./ogradi.mjs";

const MAPE = ["packages/app/src", "packages/ui/src", "src"];
const POLJA = new Set(["izvor", "datoteka", "sha256", "izlaz", "odstupanja", "korijen", "tijelo", "izvan", "dokument", "kljuc", "fontovi", "url", "animacije", "izostavi", "upozorenja"]);

export function nadjiOpise(repo) {
  const nadjeni = [];
  const hodaj = (mapa) => {
    for (const unos of readdirSync(mapa, { withFileTypes: true })) {
      if (unos.isDirectory() && unos.name !== "node_modules" && !unos.name.startsWith(".")) hodaj(join(mapa, unos.name));
      else if (unos.isFile() && unos.name.endsWith(".uzor.json")) nadjeni.push(join(mapa, unos.name));
    }
  };
  for (const mapa of MAPE) if (existsSync(join(repo, mapa))) hodaj(join(repo, mapa));
  return nadjeni.sort();
}

/** Složi izlaz jednog opisa. `greske` su razlozi zbog kojih se kopija ne smije koristiti. */
export function slozi(repo, putanjaOpisa) {
  const mapa = dirname(putanjaOpisa);
  const opis = JSON.parse(readFileSync(putanjaOpisa, "utf8"));
  const greske = [];
  for (const polje of Object.keys(opis)) if (!POLJA.has(polje)) greske.push(`nepoznato polje „${polje}”`);
  const { repo: izvorni, commit, putanja } = opis.izvor ?? {};
  if (!izvorni || !putanja || !/^[0-9a-f]{40}$/.test(commit ?? "")) greske.push("izvor treba repo, putanju i puni commit");
  for (const polje of ["datoteka", "izlaz", "sha256", "korijen", "kljuc"]) if (!opis[polje]) greske.push(`nedostaje polje „${polje}”`);
  if (greske.length > 0) return { greske, izlaz: null, tekst: null };

  // S kosom crtom na početku putanja je od korijena repoa (docs/uzori/…), inače od mape opisa.
  const bajtovi = readFileSync(join(opis.datoteka.startsWith("/") ? repo : mapa, opis.datoteka));
  const hash = createHash("sha256").update(bajtovi).digest("hex");
  if (hash !== opis.sha256) greske.push(`${opis.datoteka} nije jednak izvorniku (sha256 ${hash}); izmjena ide u datoteku odstupanja`);

  const osnova = ogradi(bajtovi.toString("utf8"), opis);
  const upozorenja = [...osnova.upozorenja];
  let tekst = `/* Napravila skripta (node scripts/css-uzora/cli.mjs). Ne uređuj.\n   Izvor: ${izvorni}@${commit.slice(0, 12)} ${putanja} */\n${osnova.css.replace(/\s*$/, "\n")}`;
  if (opis.odstupanja) {
    const dodatak = ogradi(readFileSync(join(mapa, opis.odstupanja), "utf8"), { ...opis, izostavi: [], animacije: osnova.animacije });
    upozorenja.push(...dodatak.upozorenja);
    tekst += `\n/* Odstupanja: ${opis.odstupanja} */\n${dodatak.css.replace(/\s*$/, "\n")}`;
  }
  // Upozorenje ne prolazi šutke: opis ga mora navesti, uz razlog zašto je u redu.
  const objasnjena = opis.upozorenja ?? {};
  for (const u of upozorenja) if (!objasnjena[u]) greske.push(`upozorenje bez objašnjenja: ${u}`);
  return { greske, izlaz: join(mapa, opis.izlaz), tekst, ime: relative(repo, putanjaOpisa).replaceAll("\\", "/") };
}
