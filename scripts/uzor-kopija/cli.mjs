// pnpm uzor:kopiraj <zaslon>                 dohvati izvornike, provjeri hash, složi izlaze i popis mjesta spajanja
// pnpm uzor:kopiraj --pocetak <zaslon> --izvor <repo>@<commit> --stranica <putanja u tom repou>   napiši početni opis i ispiši sve odluke
// pnpm uzor:kopiraj --dopuni <zaslon>        u opis upiši prazna mjesta za sve što čeka odluku
// pnpm uzor:kopiraj --pokreni <zaslon>       otvori uzor i kopiju u Chromiumu i usporedi greške i ponašanje
// pnpm uzor:kopiraj --provjeri [zaslon]      ništa ne piše; pada kad nešto nije kako piše u opisu
// Izvor: --klon <mapa> ili --klon <repo>=<mapa> (i varijabla UZOR_KLON), inače GitHub. Upute: scripts/uzor-kopija/README.md
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { izGradnje } from "./gradnja.mjs";
import { izKlona, sGitHuba } from "./izvor.mjs";
import { MAPA, dohvati, nadjiZaslone, procitajOpis, provjeri, slozi, zapisi } from "./kopija.mjs";
import { dopuni, pocni } from "./pocetak.mjs";

const OVAJ_REPO = "ductura/Institution_front_web_chrome";
const UPOTREBA = "upotreba: pnpm uzor:kopiraj <zaslon> | --pocetak <zaslon> --izvor <repo>@<commit> --stranica <putanja> [--u <mapa>] [--samostalno] [--gradnja <datoteka.json>] | --dopuni <zaslon> | --pokreni <zaslon> [--snimke <mapa>] | --provjeri [zaslon]";
const repoAlata = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const klonovi = new Map();
/** Izvor jednog repoa na jednom commitu: zadani klon, ovaj repo kad ima commit, inače GitHub. */
function izvorZa(repo, commit) {
  const mapa = klonovi.get(repo) ?? klonovi.get("");
  if (mapa && (klonovi.has(repo) || repo !== OVAJ_REPO)) return izKlona(mapa, commit);
  if (repo === OVAJ_REPO) try { return izKlona(repoAlata, commit); } catch { /* plitki klon nema taj commit */ }
  return sGitHuba(repo, commit);
}
async function izvorOpisa({ repo, commit, gradnja }) {
  return gradnja ? izGradnje(gradnja, { repo, commit }, izvorZa) : izvorZa(repo, commit);
}

const ispisiSve = (redci) => { for (const g of redci) console.error(`  ${g.replaceAll("\n", "\n  ")}`); };
const ispisiPrazno = (p) => console.log(`  čeka tvoju odluku ili razlog: upozorenja ${p.upozorenja}, izostavljene datoteke ${p.izostavljeno}, nalazi ${p.objasnjeno} (polja „razlog”: "" u opisu)`);

function ispisiIshod(zaslon, s) {
  const stanja = (x) => s.analiza.nalazi.filter((n) => n.stanje === x).length;
  const jednakih = s.izlazi.filter((x) => x.kako === "jednako izvorniku").length;
  console.log(`uzor ${zaslon}: kopirano ${s.kopirano}, u aplikaciju ${s.izlazi.length} (jednakih izvorniku ${jednakih})`);
  console.log(`  za spojiti: ${s.analiza.mjesta.length} mjesta, od toga za gašenje pri izlasku ${s.analiza.zaGasenje}`);
  console.log(`  u HTML-u: nezaštićeno ${stanja("nezasticeno")}, provjeri ${stanja("provjeri")}, kroz zaštitu ${s.analiza.zasticenih}`);
  console.log(`  CSP aplikacije blokira: ${stanja("csp")}${s.analiza.dopustenih ? ` (dopušteno opisom ${s.analiza.dopustenih})` : ""}`);
  if (s.neanalizirano.length > 0) console.log(`  nije analizirano: ${s.neanalizirano.length} datoteka`);
  if (s.neobjasnjeno.length + s.zastarjelo.length > 0) console.log(`  --provjeri pada dok se ne objasni ${s.neobjasnjeno.length} izraza (zastarjelih objašnjenja: ${s.zastarjelo.length}); prazna mjesta upisuje --dopuni`);
  console.log(`  puni popis: ${MAPA}/${zaslon}/spajanje.txt`);
}

try {
  const { values: o, positionals } = parseArgs({
    args: process.argv.slice(2).filter((a) => a !== "--"), allowPositionals: true,
    options: {
      klon: { type: "string", multiple: true }, korijen: { type: "string" }, provjeri: { type: "boolean" }, pocetak: { type: "boolean" }, dopuni: { type: "boolean" }, pokreni: { type: "boolean" },
      stranica: { type: "string", multiple: true }, izvor: { type: "string" }, u: { type: "string" }, samostalno: { type: "boolean" }, gradnja: { type: "string" }, snimke: { type: "string" },
    },
  });
  const korijen = resolve(o.korijen ?? repoAlata);
  for (const k of o.klon ?? (process.env.UZOR_KLON ? [process.env.UZOR_KLON] : [])) {
    const m = /^([\w.-]+\/[\w.-]+)=(.+)$/.exec(k);
    klonovi.set(m ? m[1] : "", resolve(m ? m[2] : k));
  }
  const [zaslon, ...visak] = positionals;
  const nacina = [o.provjeri, o.pocetak, o.dopuni, o.pokreni].filter(Boolean).length;
  if (visak.length > 0 || nacina > 1 || (!zaslon && !o.provjeri)) throw new Error(UPOTREBA);

  if (o.provjeri) {
    let palo = 0;
    const zasloni = zaslon ? [zaslon] : nadjiZaslone(korijen);
    if (zasloni.length === 0) throw new Error(`ništa nije provjereno: u ${MAPA} nema nijednog uzor.json`);
    for (const z of zasloni) {
      const { greske } = provjeri(korijen, z);
      if (greske.length === 0) { console.log(`uzor ${z}: u redu`); continue; }
      palo += 1;
      console.error(`uzor ${z}: ${greske.length} grešaka`);
      ispisiSve(greske.slice(0, 20));
      if (greske.length > 20) console.error(`  … i još ${greske.length - 20} (puni popis: ${MAPA}/${z}/spajanje.txt)`);
    }
    process.exitCode = palo ? 1 : 0;
  } else if (o.pocetak) {
    if (!o.stranica) throw new Error(UPOTREBA);
    const m = /^([\w.-]+\/[\w.-]+)@([0-9a-f]{40})$/.exec(o.izvor ?? "");
    if (!m) throw new Error("--izvor treba <repo>@<puni commit>, npr. ductura/.github@35b3386b2b6656383099b9cffdf5d4da3e7bc539");
    const gradnja = o.gradnja ? JSON.parse(readFileSync(resolve(o.gradnja), "utf8")) : undefined;
    const odakle = { repo: m[1], commit: m[2], ...(gradnja ? { gradnja } : {}) };
    const izvor = await izvorOpisa(odakle);
    try {
      const r = await pocni(korijen, zaslon, odakle, o.stranica, izvor, { u: o.u ?? `packages/app/public/uzor/${zaslon}`, samostalno: o.samostalno });
      console.log(`uzor ${zaslon}: napisan ${MAPA}/${zaslon}/uzor.json (izvor ${odakle.repo}@${odakle.commit.slice(0, 12)})`);
      if (r.nemaUIzvoru.length > 0) console.log(`  stranica traži ${r.nemaUIzvoru.length} datoteka kojih ni u uzoru nema: ${r.nemaUIzvoru.map((n) => n.putanja).join(", ")}`);
      if (r.nekoristene.length > 0) console.log(`  u istoj mapi, a stranica ih ne traži: ${r.nekoristene.length} (${r.nekoristene.slice(0, 6).join(", ")}${r.nekoristene.length > 6 ? ", …" : ""})`);
      ispisiPrazno(r.prazno);
      if (r.greske.length > 0) { console.log("  prije kopiranja odluči:"); ispisiSve(r.greske); }
    } finally { izvor.zatvori?.(); }
  } else if (o.dopuni) {
    const r = dopuni(korijen, zaslon);
    console.log(`uzor ${zaslon}: dopunjen ${MAPA}/${zaslon}/uzor.json`);
    ispisiPrazno(r.prazno);
    if (r.greske.length > 0) { console.log("  prije kopiranja odluči:"); ispisiSve(r.greske); }
  } else if (o.pokreni) {
    const { pokreni, redakIshoda, uRedu } = await import("./pokreni.mjs");
    const ishodi = await pokreni(korijen, zaslon, o.snimke && resolve(o.snimke));
    for (const i of ishodi) console.log(redakIshoda(i));
    process.exitCode = ishodi.every(uRedu) ? 0 : 1;
  } else {
    const { opis } = procitajOpis(korijen, zaslon);
    const izvor = await izvorOpisa(opis.izvor);
    try { await dohvati(korijen, zaslon, izvor); } finally { izvor.zatvori?.(); }
    const s = slozi(korijen, zaslon);
    if (s.greske.length > 0) {
      console.error(`uzor ${zaslon}: ništa nije upisano; ${s.greske.length} stavki čeka odluku ili popravak`);
      ispisiSve(s.greske);
      process.exitCode = 1;
    } else {
      zapisi(korijen, zaslon, s);
      ispisiIshod(zaslon, s);
    }
  }
} catch (e) {
  console.error(`uzor-kopija: ${e.message}`);
  process.exitCode = 1;
}
