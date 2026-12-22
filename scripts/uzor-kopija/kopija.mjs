// Jedan zaslon: opis, hashevi izvornika, izlazi za aplikaciju i popis mjesta spajanja.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, extname, join, posix } from "node:path";

import { ogradi } from "../css-uzora/ogradi.mjs";
import { analiziraj } from "./mjesta.mjs";

export const MAPA = "docs/uzori";
// Datoteke na koje se zaslon oslanja (učitava ih njegov HTML), a ne kopiraju se u aplikaciju.
const KONTEKST = "_kontekst/";
const POLJA = new Set(["izvor", "datoteke", "kontekst", "css", "zastita", "izmjene", "objasnjeno", "zakljucano", "sha256"]);
const CSS_POLJA = ["korijen", "tijelo", "izvan", "dokument", "kljuc", "fontovi", "url", "animacije", "izostavi", "odstupanja", "upozorenja"];
const BINARNE = new Set([".png", ".jpg", ".jpeg", ".gif", ".ico", ".webp", ".woff", ".woff2", ".ttf", ".otf", ".zip", ".tgz", ".gz", ".pdf"]);
const SKRIPTE = new Set([".js", ".mjs", ".cjs", ".html"]);

export const hash = (b) => createHash("sha256").update(b).digest("hex");
const citljivo = (putanja) => (existsSync(putanja) ? readFileSync(putanja) : null);
const binarna = (ime, b) => BINARNE.has(extname(ime).toLowerCase()) || b.includes(0);
const sigurna = (p) => typeof p === "string" && p !== "" && !posix.isAbsolute(p) && !/^[A-Za-z]:|\\/.test(p) && !p.split("/").includes("..");

export const nadjiZaslone = (korijen) => (existsSync(join(korijen, MAPA))
  ? readdirSync(join(korijen, MAPA), { withFileTypes: true }).filter((u) => u.isDirectory() && existsSync(join(korijen, MAPA, u.name, "uzor.json"))).map((u) => u.name).sort()
  : []);

function datotekeU(mapa, prefiks = "") {
  if (!existsSync(mapa)) return [];
  return readdirSync(mapa, { withFileTypes: true }).flatMap((u) => (u.isDirectory() ? datotekeU(join(mapa, u.name), `${prefiks}${u.name}/`) : [prefiks + u.name]));
}

export function procitajOpis(korijen, zaslon) {
  if (!/^[\w-]+$/.test(zaslon)) throw new Error(`ime zaslona „${zaslon}” nije ispravno`);
  const putanja = join(korijen, MAPA, zaslon, "uzor.json");
  if (!existsSync(putanja)) throw new Error(`nema ${MAPA}/${zaslon}/uzor.json (primjer: scripts/uzor-kopija/README.md)`);
  const opis = JSON.parse(readFileSync(putanja, "utf8"));
  const greske = Object.keys(opis).filter((k) => !POLJA.has(k)).map((k) => `nepoznato polje „${k}”`);
  const { repo, commit, mapa } = opis.izvor ?? {};
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? "") || !/^[0-9a-f]{40}$/.test(commit ?? "") || !sigurna(mapa)) greske.push("izvor treba repo, puni commit i mapu");
  if (!Array.isArray(opis.datoteke) || opis.datoteke.length === 0) greske.push("datoteke: popis je prazan");
  for (const p of opis.kontekst ?? []) if (!sigurna(p)) greske.push(`kontekst: putanja „${p}” nije dopuštena`);
  for (const d of opis.datoteke ?? []) {
    if (d.iz !== "." && !sigurna(d.iz)) greske.push(`datoteke: putanja „${d.iz}” nije dopuštena`);
    if (d.u !== undefined && !sigurna(d.u)) greske.push(`datoteke: odredište „${d.u}” nije dopušteno`);
    if (d.analiza === false && !d.razlog) greske.push(`datoteke: „${d.iz}” bez analize treba razlog`);
  }
  for (const z of opis.izmjene ?? []) if (!z.datoteka || !z.trazi || !(typeof z.zamijeni === "string" || sigurna(z.zamijeniIz)) || !(z.broj >= 1) || !z.razlog) greske.push(`izmjena treba datoteku, trazi, zamijeni (ili zamijeniIz), broj i razlog: ${JSON.stringify(z).slice(0, 100)}`);
  for (const o of opis.objasnjeno ?? []) if (!o.datoteka || !o.izraz || !(o.broj >= 1) || !o.razlog) greske.push(`objasnjeno treba datoteku, izraz, broj i razlog: ${JSON.stringify(o).slice(0, 100)}`);
  if (greske.length > 0) throw new Error(greske.join("\n"));
  return { opis, putanja };
}

/** Pravilo popisa koje vrijedi za datoteku: točno ime pobjeđuje mapu, dulja mapa pobjeđuje kraću. */
function pravilo(datoteke, rel) {
  const mapa = (d) => (d.iz === "." ? "" : d.iz.replace(/\/?$/, "/"));
  return datoteke.find((d) => d.iz === rel) ?? datoteke.filter((d) => rel.startsWith(mapa(d))).sort((a, b) => mapa(b).length - mapa(a).length)[0];
}

function odrediste(d, rel) {
  if (!d.u) return null;
  if (d.iz === rel) return d.u;
  return `${d.u.replace(/\/$/, "")}/${d.iz === "." ? rel : rel.slice(d.iz.replace(/\/?$/, "/").length)}`;
}

/** Dohvati izvornike i spremi ih bajt po bajt. Hash se upisuje samo prvi put; razlika je greška. */
export async function dohvati(korijen, zaslon, izvor) {
  const { opis, putanja } = procitajOpis(korijen, zaslon);
  const { commit, mapa, zbrojevi } = opis.izvor;
  if (opis.zakljucano && opis.zakljucano !== commit) throw new Error(`commit je promijenjen (hashevi su za ${opis.zakljucano.slice(0, 12)}). Za novi izvor obriši „sha256” i „zakljucano” te mapu izvornik/.`);
  const sve = (await izvor.popis(mapa)).map((p) => p.slice(mapa.length + 1)).filter(Boolean);
  for (const d of opis.datoteke) if (!sve.some((rel) => pravilo([d], rel))) throw new Error(`u ${mapa} nema „${d.iz}”`);
  const popis = sve.filter((rel) => pravilo(opis.datoteke, rel)).sort();

  const poznati = new Map();
  if (zbrojevi) for (const red of (await izvor.citaj(zbrojevi)).toString("utf8").split("\n")) {
    const m = /^([0-9a-f]{64}) [ *](.+?)\r?$/.exec(red);
    if (m) poznati.set(posix.join(posix.dirname(zbrojevi), m[2]), m[1]);
  }

  const sha256 = opis.sha256 ?? {};
  const greske = [], pisati = [];
  const izvorne = new Map([...popis.map((rel) => [rel, `${mapa}/${rel}`]), ...(opis.kontekst ?? []).map((p) => [KONTEKST + p, p])]);
  for (const [rel, uIzvoru] of izvorne) {
    if (!sigurna(rel)) throw new Error(`putanja iz izvora nije dopuštena: ${rel}`);
    const bajtovi = await izvor.citaj(uIzvoru);
    const h = hash(bajtovi);
    if (poznati.has(uIzvoru) && poznati.get(uIzvoru) !== h) greske.push(`${rel}: sha256 nije kao u ${zbrojevi}`);
    if (sha256[rel] && sha256[rel] !== h) greske.push(`${rel}: izvor nema upisani sha256`);
    const cilj = join(korijen, MAPA, zaslon, "izvornik", rel);
    const staro = citljivo(cilj);
    if (staro && hash(staro) !== h) greske.push(`${rel}: kopija u izvornik/ je mijenjana; obriši je ako je treba ponovno dohvatiti`);
    sha256[rel] ??= h;
    pisati.push([cilj, bajtovi, staro]);
  }
  for (const rel of Object.keys(sha256)) if (!izvorne.has(rel)) greske.push(`${rel}: ima hash, a nije u popisu ili izvoru; obriši ga iz „sha256” ako je namjerno`);
  if (greske.length > 0) throw new Error(greske.join("\n"));

  for (const [cilj, bajtovi, staro] of pisati) if (!staro) { mkdirSync(dirname(cilj), { recursive: true }); writeFileSync(cilj, bajtovi); }
  const poredani = Object.fromEntries(Object.keys(sha256).sort().map((k) => [k, sha256[k]]));
  if (opis.zakljucano !== commit || JSON.stringify(opis.sha256) !== JSON.stringify(poredani)) {
    writeFileSync(putanja, `${JSON.stringify({ ...opis, zakljucano: commit, sha256: poredani }, null, 2)}\n`);
  }
  return popis.length;
}

/** Iz spremljenih izvornika izračunaj sve izlaze, popis mjesta spajanja i greške. Ništa ne piše. */
export function slozi(korijen, zaslon) {
  const { opis } = procitajOpis(korijen, zaslon);
  const baza = join(korijen, MAPA, zaslon);
  const { repo, commit, mapa } = opis.izvor;
  const greske = [];
  const sha256 = opis.sha256 ?? {};
  if (Object.keys(sha256).length === 0) greske.push("nema upisanih hasheva; pokreni kopiranje");
  if (opis.zakljucano !== commit) greske.push("commit u opisu nije onaj za koji vrijede hashevi");
  for (const rel of datotekeU(join(baza, "izvornik"))) if (!sha256[rel]) greske.push(`izvornik/${rel} nema hash u opisu`);

  const izvornici = [], kontekst = [];
  for (const p of opis.kontekst ?? []) if (!sha256[KONTEKST + p]) greske.push(`kontekst „${p}” nije dohvaćen`);
  for (const [rel, h] of Object.entries(sha256)) {
    const bajtovi = sigurna(rel) ? citljivo(join(baza, "izvornik", rel)) : null;
    if (!bajtovi) greske.push(`nedostaje izvornik/${rel}`);
    else if (hash(bajtovi) !== h) greske.push(`izvornik/${rel} je mijenjan (sha256 nije kao u opisu)`);
    if (rel.startsWith(KONTEKST)) {
      if (bajtovi) kontekst.push({ ime: rel, tekst: bajtovi.toString("utf8") });
      continue;
    }
    const d = pravilo(opis.datoteke, rel);
    if (!d) greske.push(`${rel} ima hash, a nije u popisu datoteka`);
    if (bajtovi && d) izvornici.push({ rel, bajtovi, d });
  }
  for (const d of opis.datoteke) if (!Object.keys(sha256).some((rel) => !rel.startsWith(KONTEKST) && pravilo([d], rel))) greske.push(`popis „${d.iz}” nema nijednu kopiranu datoteku`);

  // Izmjene: točan tekst i točan broj pojavljivanja, redom kojim su popisane.
  const tekstovi = new Map();
  for (const z of opis.izmjene ?? []) {
    const izvornik = izvornici.find((x) => x.rel === z.datoteka);
    if (!izvornik || !izvornik.d.u) { greske.push(`izmjena: „${z.datoteka}” nije datoteka koja ide u aplikaciju`); continue; }
    const tekst = tekstovi.get(z.datoteka) ?? izvornik.bajtovi.toString("utf8").replace(/\r\n/g, "\n");
    const nova = typeof z.zamijeni === "string" ? z.zamijeni : citljivo(join(baza, z.zamijeniIz))?.toString("utf8").replace(/\r\n/g, "\n");
    if (nova === undefined) { greske.push(`izmjena: nema datoteke ${z.zamijeniIz}`); continue; }
    const dijelovi = tekst.split(z.trazi);
    if (dijelovi.length - 1 !== z.broj) greske.push(`izmjena u ${z.datoteka}: očekujem ${z.broj}, našao ${dijelovi.length - 1}: ${JSON.stringify(z.trazi.slice(0, 80))} (${z.razlog})`);
    tekstovi.set(z.datoteka, dijelovi.join(nova));
  }

  // Ograničeni CSS; imena animacija iz svih datoteka zaslona preimenuju se jednako.
  const cssPostavke = (x) => (x.d.css === false || opis.css === false ? null : { ...opis.css, ...x.d.css });
  const css = izvornici.filter((x) => x.d.u && extname(x.rel) === ".css" && cssPostavke(x));
  const tekstCss = (x) => tekstovi.get(x.rel) ?? x.bajtovi.toString("utf8").replace(/\r\n/g, "\n");
  const animacije = new Set();
  for (const x of css) {
    try { for (const a of ogradi(tekstCss(x), cssPostavke(x)).animacije) animacije.add(a); } catch { /* greška se prijavi niže */ }
  }

  const izlazi = [], odredista = new Set();
  for (const x of izvornici) {
    const u = odrediste(x.d, x.rel);
    if (!u) continue;
    if (odredista.has(u) || u.startsWith(`${MAPA}/${zaslon}/`)) greske.push(`odredište ${u} nije dopušteno ili se ponavlja`);
    odredista.add(u);
    let bajtovi = x.bajtovi;
    if (css.includes(x)) {
      const postavke = { ...cssPostavke(x), animacije: [...animacije] };
      for (const k of Object.keys(postavke)) if (!CSS_POLJA.includes(k)) greske.push(`css: nepoznato polje „${k}”`);
      try {
        const osnova = ogradi(tekstCss(x), postavke);
        const upozorenja = [...osnova.upozorenja];
        let tekst = `/* Napravila skripta (pnpm uzor:kopiraj ${zaslon}). Ne uređuj.\n   Izvor: ${repo}@${commit.slice(0, 12)} ${mapa}/${x.rel} */\n${osnova.css.replace(/\s*$/, "\n")}`;
        if (postavke.odstupanja) {
          const dodatak = ogradi(readFileSync(join(baza, postavke.odstupanja), "utf8"), { ...postavke, izostavi: [], animacije: osnova.animacije });
          upozorenja.push(...dodatak.upozorenja);
          tekst += `\n/* Odstupanja: ${postavke.odstupanja} */\n${dodatak.css.replace(/\s*$/, "\n")}`;
        }
        for (const w of upozorenja) if (!postavke.upozorenja?.[w]) greske.push(`${x.rel}: upozorenje bez objašnjenja: ${w}`);
        bajtovi = Buffer.from(tekst);
      } catch (e) {
        greske.push(`${x.rel}: ${e.message}`);
        continue;
      }
    } else if (tekstovi.has(x.rel)) bajtovi = Buffer.from(tekstovi.get(x.rel));
    else if (!binarna(x.rel, bajtovi) && bajtovi.includes("\r\n")) bajtovi = Buffer.from(bajtovi.toString("utf8").replace(/\r\n/g, "\n"));
    izlazi.push({ rel: x.rel, u, bajtovi });
  }

  // Analiza onoga što ide u aplikaciju; datoteke bez odredišta analiziraju se kao izvornik.
  const skripte = [], neanalizirano = [];
  for (const x of izvornici) {
    if (!SKRIPTE.has(extname(x.rel))) continue;
    if (x.d.analiza === false) neanalizirano.push({ rel: x.rel, razlog: x.d.razlog });
    else skripte.push({ ime: x.rel, tekst: tekstovi.get(x.rel) ?? x.bajtovi.toString("utf8") });
  }
  const analiza = analiziraj([...skripte, ...kontekst.map((x) => ({ ...x, samoKontekst: true }))], { zastita: opis.zastita });

  const brojevi = new Map();
  for (const n of analiza.nalazi) brojevi.set(`${n.datoteka}\0${n.izraz}`, (brojevi.get(`${n.datoteka}\0${n.izraz}`) ?? 0) + 1);
  const objasnjeno = new Map((opis.objasnjeno ?? []).map((o) => [`${o.datoteka}\0${o.izraz}`, o]));
  const neobjasnjeno = [];
  for (const [kljuc, broj] of brojevi) if (broj > (objasnjeno.get(kljuc)?.broj ?? 0)) {
    const [datoteka, izraz] = kljuc.split("\0");
    neobjasnjeno.push({ datoteka, izraz, broj, objasnjenih: objasnjeno.get(kljuc)?.broj ?? 0 });
  }
  const zastarjelo = [...objasnjeno].filter(([k, o]) => (brojevi.get(k) ?? 0) < o.broj).map(([, o]) => o);

  const izvjestaj = ispisMjesta({ zaslon, repo, commit, mapa, opis, izlazi, analiza, neanalizirano });
  return { greske, izlazi, izvjestaj, analiza, neanalizirano, neobjasnjeno, zastarjelo, kopirano: izvornici.length };
}

function ispisMjesta({ zaslon, repo, commit, mapa, opis, izlazi, analiza, neanalizirano }) {
  const r = [`Mjesta spajanja: ${zaslon}`, `Izvor: ${repo}@${commit} ${mapa}`, "Napravila skripta (pnpm uzor:kopiraj). Retci se odnose na izlaz za aplikaciju.", ""];
  const stanja = (s) => analiza.nalazi.filter((n) => n.stanje === s).length;
  r.push(`Interpolacije u HTML-u: nezaštićeno ${stanja("nezasticeno")}, provjeri ${stanja("provjeri")}, kroz zaštitu ${analiza.zasticenih}`, "");
  if (neanalizirano.length > 0) r.push("NIJE ANALIZIRANO", ...neanalizirano.map((n) => `  ${n.rel}: ${n.razlog}`), "");
  const objasnjenja = new Map((opis.objasnjeno ?? []).map((o) => [`${o.datoteka}\0${o.izraz}`, o.razlog]));
  for (const [stanje, naslov] of [["nezasticeno", "NEZAŠTIĆENO"], ["provjeri", "PROVJERI"]]) {
    r.push(naslov);
    for (const n of analiza.nalazi.filter((x) => x.stanje === stanje)) {
      const o = objasnjenja.get(`${n.datoteka}\0${n.izraz}`);
      r.push(`  ${n.datoteka}:${n.redak}  ${n.izraz}  (${n.zasto})${o ? `  objašnjeno: ${o}` : ""}`);
    }
    r.push("");
  }
  for (const vrsta of [...new Set(analiza.mjesta.map((m) => m.vrsta))].sort()) {
    const ove = analiza.mjesta.filter((m) => m.vrsta === vrsta);
    r.push(`${vrsta} (${ove.length})`, ...ove.map((m) => `  ${m.datoteka}:${m.redak}  ${m.isjecak}`), "");
  }
  r.push("Namjerne izmjene", ...(opis.izmjene ?? []).map((z) => `  ${z.datoteka} ×${z.broj}: ${z.razlog}`), "", "Odredišta", ...izlazi.map((x) => `  ${x.rel} -> ${x.u}`), "");
  return r.join("\n");
}

export const putIzvjestaja = (korijen, zaslon) => join(korijen, MAPA, zaslon, "spajanje.txt");

/** Upiši izlaze i popis mjesta spajanja; ništa ako postoji greška. */
export function zapisi(korijen, zaslon, slozeno) {
  if (slozeno.greske.length > 0) return;
  for (const x of slozeno.izlazi) {
    const cilj = join(korijen, x.u);
    mkdirSync(dirname(cilj), { recursive: true });
    writeFileSync(cilj, x.bajtovi);
  }
  writeFileSync(putIzvjestaja(korijen, zaslon), slozeno.izvjestaj);
}

/** Svi razlozi zbog kojih --provjeri pada. */
export function provjeri(korijen, zaslon) {
  const s = slozi(korijen, zaslon);
  const greske = [...s.greske];
  for (const x of s.izlazi) {
    const postoji = citljivo(join(korijen, x.u));
    // Checkout s core.autocrlf smije imati CRLF u izlazu; sadržaj mora biti isti.
    const isto = postoji && (postoji.equals(x.bajtovi) || (!binarna(x.rel, x.bajtovi) && postoji.toString("utf8").replace(/\r\n/g, "\n") === x.bajtovi.toString("utf8")));
    if (!isto) greske.push(`izlaz nije svjež: ${x.u}`);
  }
  if (s.greske.length === 0 && citljivo(putIzvjestaja(korijen, zaslon))?.toString("utf8").replace(/\r\n/g, "\n") !== s.izvjestaj) greske.push("spajanje.txt nije svjež");
  for (const n of s.neobjasnjeno) greske.push(`nova nezaštićena interpolacija: ${n.datoteka}: ${n.izraz} (ima ${n.broj}, objašnjeno ${n.objasnjenih})`);
  for (const o of s.zastarjelo) greske.push(`objašnjenje više ne pogađa: ${o.datoteka}: ${o.izraz}`);
  return { ...s, greske };
}
