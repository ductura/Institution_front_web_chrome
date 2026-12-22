// pnpm uzor:kopiraj <zaslon> [--klon <mapa>] [--korijen <mapa>]
//   dohvati izvornike (lokalni klon iz --klon ili UZOR_KLON, inače GitHub), provjeri hash,
//   složi izlaze za aplikaciju i popis mjesta spajanja
// pnpm uzor:kopiraj --provjeri [zaslon]   ništa ne piše; pada kad nešto nije kako piše u opisu
// Upute i primjer opisa: scripts/uzor-kopija/README.md
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { izKlona, sGitHuba } from "./izvor.mjs";
import { MAPA, dohvati, nadjiZaslone, procitajOpis, provjeri, slozi, zapisi } from "./kopija.mjs";

const argumenti = process.argv.slice(2).filter((a) => a !== "--");
const vrijednost = (ime) => {
  const i = argumenti.indexOf(ime);
  if (i < 0) return undefined;
  const [, v] = argumenti.splice(i, 2);
  if (!v) throw new Error(`${ime} treba mapu`);
  return resolve(v);
};

try {
  const korijen = vrijednost("--korijen") ?? join(dirname(fileURLToPath(import.meta.url)), "..", "..");
  const klon = vrijednost("--klon") ?? process.env.UZOR_KLON;
  const samoProvjera = argumenti.includes("--provjeri");
  const [zaslon, ...visak] = argumenti.filter((a) => a !== "--provjeri");
  if (visak.length > 0 || zaslon?.startsWith("-") || (!zaslon && !samoProvjera)) throw new Error("upotreba: pnpm uzor:kopiraj <zaslon> [--klon <mapa>] | --provjeri [zaslon]");

  if (samoProvjera) {
    let palo = 0;
    for (const z of zaslon ? [zaslon] : nadjiZaslone(korijen)) {
      const { greske } = provjeri(korijen, z);
      if (greske.length === 0) { console.log(`uzor ${z}: u redu`); continue; }
      palo += 1;
      console.error(`uzor ${z}: ${greske.length} grešaka`);
      for (const g of greske.slice(0, 20)) console.error(`  ${g}`);
      if (greske.length > 20) console.error(`  … i još ${greske.length - 20} (puni popis: ${MAPA}/${z}/spajanje.txt)`);
    }
    process.exitCode = palo ? 1 : 0;
  } else {
    const { opis } = procitajOpis(korijen, zaslon);
    const { repo, commit } = opis.izvor;
    await dohvati(korijen, zaslon, klon ? izKlona(klon, commit) : sGitHuba(repo, commit));
    const s = slozi(korijen, zaslon);
    if (s.greske.length > 0) {
      for (const g of s.greske) console.error(`uzor ${zaslon}: ${g}`);
      process.exitCode = 1;
    } else {
      zapisi(korijen, zaslon, s);
      const stanja = (x) => s.analiza.nalazi.filter((n) => n.stanje === x).length;
      console.log(`uzor ${zaslon}: kopirano ${s.kopirano}, u aplikaciju ${s.izlazi.length}`);
      console.log(`  za spojiti: ${s.analiza.mjesta.length} mjesta`);
      console.log(`  u HTML-u: nezaštićeno ${stanja("nezasticeno")}, provjeri ${stanja("provjeri")}, kroz zaštitu ${s.analiza.zasticenih}`);
      if (s.neanalizirano.length > 0) console.log(`  nije analizirano: ${s.neanalizirano.length} datoteka`);
      if (s.neobjasnjeno.length + s.zastarjelo.length > 0) console.log(`  --provjeri pada dok se ne objasni ${s.neobjasnjeno.length} izraza (zastarjelih objašnjenja: ${s.zastarjelo.length})`);
      console.log(`  puni popis: ${MAPA}/${zaslon}/spajanje.txt`);
    }
  }
} catch (e) {
  console.error(`uzor-kopija: ${e.message}`);
  process.exitCode = 1;
}
