// fakultet-lint (FAK-12): naziv, kratica, oznaka ili stil jednog fakulteta ne stoji u općem kodu ni tekstu.
// Pravila fakulteta su podaci (Lekta, poslužitelj), nikad zadana vrijednost za sve. Čisti ESM bez ovisnosti.
// Popis fakulteta čita se iz Lektina kataloga, pa vrijedi za svaki fakultet, ne samo za jedan.
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

export const KORIJENI = ["src", "packages/app/src", "packages/app/app", "packages/ui/src", "packages/editor-core/src", "locales"];
const PRESKOCI = new Set(["node_modules", ".next", "dist", "test-results", "test-fakes", "browser"]);
const KATALOG = "packages/lekta/data/catalog/zagreb-catalog.json";
/** Oznake koje su i obične riječi ili tehničke kratice; takav fakultet hvata se po punom nazivu. */
export const VISEZNACNE = new Set(["grad", "inf", "alu", "adu", "bak", "pravo", "hks", "aspira", "effectus", "vern", "arh", "iv", "matematika", "more"]);
const izbjegni = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Uzorak koji hvata oznaku ("fpzg", "fpzg-…"), kraticu (FPZG) i puni naziv svakog fakulteta iz kataloga. */
export function uzorakFakulteta(katalog) {
  const sastavnice = katalog.flatMap((s) => s.units);
  const oznake = [...new Set(sastavnice.map((u) => u.id))].filter((id) => !VISEZNACNE.has(id)).map(izbjegni);
  const nazivi = [...new Set(sastavnice.map((u) => u.name))].sort((a, b) => b.length - a.length).map(izbjegni);
  return new RegExp([
    `(?<=["'\`])(?:${oznake.join("|")})(?=["'\`-])`,
    `(?<![\\p{L}\\p{N}_])(?:${oznake.map((o) => o.toUpperCase()).join("|")})(?![\\p{L}\\p{N}_])`,
    `(?:${nazivi.join("|")})(?!\\p{L})`,
    // Sklonjeni oblik naziva u rečenici.
    "Fakultet[aue]?(?:om)? političkih znanosti",
  ].join("|"), "gu");
}

/** Komentari se ne provjeravaju: ondje fakultet smije biti primjer. Reci ostaju na svojem mjestu. */
export function bezKomentara(src) {
  return src.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|(?<![:\\])\/\/[^\n]*/g,
    (m, niz) => niz ?? m.replace(/[^\n]/g, " "));
}

/** Nalazi jednog izvora; najviše jedan po retku. */
export function lintIzvor(src, uzorak) {
  return bezKomentara(src).split("\n").flatMap((redak, i) => {
    const nadeno = redak.match(uzorak);
    return nadeno ? [{ line: i + 1, nadeno: [...new Set(nadeno)].join(", "), tekst: redak.trim().slice(0, 140) }] : [];
  });
}

const jeIzvor = (ime) => /\.(?:ts|tsx|mjs|json)$/.test(ime) && !/\.(?:test|spec)\.|\.d\.m?ts$|generated/.test(ime);

export function lintRepo(korijen) {
  const uzorak = uzorakFakulteta(JSON.parse(readFileSync(join(korijen, KATALOG), "utf8")));
  const nalazi = [];
  const hodaj = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (PRESKOCI.has(e.name)) continue;
      const p = join(dir, e.name);
      if (e.isDirectory()) hodaj(p);
      else if (jeIzvor(e.name)) {
        const datoteka = relative(korijen, p).split(sep).join("/");
        for (const n of lintIzvor(readFileSync(p, "utf8"), uzorak)) nalazi.push({ datoteka, ...n });
      }
    }
  };
  for (const k of KORIJENI) hodaj(join(korijen, k));
  return nalazi;
}

/** Iznimka: { datoteka, broj, razlog, zadatak }. Broj mora biti točan: novi nalaz pada, a uklonjeni se briše s popisa. */
export function provjeri(nalazi, iznimke) {
  const greske = [];
  const po = Map.groupBy(nalazi, (n) => n.datoteka);
  const vidjene = new Set();
  for (const i of iznimke) {
    if (!i.datoteka || !Number.isInteger(i.broj) || i.broj < 1) greske.push(`neispravna iznimka: ${JSON.stringify(i)}`);
    if (!i.razlog || i.razlog.trim().length < 10) greske.push(`iznimka bez razloga: ${i.datoteka}`);
    if (!/^(?:trajno|(?:FAK|ED|OA)-[A-Z0-9-]+)$/.test(i.zadatak ?? "")) greske.push(`iznimka bez zadatka: ${i.datoteka}`);
    if (vidjene.has(i.datoteka)) greske.push(`datoteka dvaput u iznimkama: ${i.datoteka}`);
    vidjene.add(i.datoteka);
    const broj = po.get(i.datoteka)?.length ?? 0;
    if (broj < i.broj) greske.push(`${i.datoteka}: dopušteno je ${i.broj}, a ostalo je ${broj}; smanji ili ukloni iznimku`);
  }
  const dopusteno = new Map(iznimke.map((i) => [i.datoteka, i.broj]));
  const novi = [...po].flatMap(([datoteka, svi]) => (svi.length > (dopusteno.get(datoteka) ?? 0) ? svi : []));
  return { greske, novi };
}
