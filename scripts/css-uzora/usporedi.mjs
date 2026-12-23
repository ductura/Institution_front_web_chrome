// pnpm uzor:usporedi <opis.usporedba.json> [--sirine 1440,400] [--teme light] [--stanja "ime,ime"] [--bez-istrazivanja] [--temeljito] [--poslova 4] [--sve]
// Otvara uzor i naš zaslon, na obje strane radi isto i ispisuje samo razlike.
// Izlaz: 0 jednako u izmjerenom, 1 ima razlika, 2 neispravan opis, 3 usporedba nije potpuna.
// Upute i primjer opisa: scripts/css-uzora/README.md
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { cpus, freemem } from "node:os";
import { isAbsolute, join } from "node:path";
import { pathToFileURL } from "node:url";

import { GRANICE, Pokrivenost, istrazi, ponovi } from "./istrazi.mjs";
import { Nedosegnuto, Par } from "./par.mjs";
import { Zbirka, primijeniOdstupanja, usporediAnimacije } from "./stablo.mjs";
import { REPO, Strana, pripremiAdresu } from "./strana.mjs";

const POLJA = new Set(["uzor", "nas", "korijeni", "sirine", "teme", "stanja", "odstupanja", "omotaci", "nazivi", "kljuc", "istrazi", "preskoci", "granice", "najmanje", "vrijeme", "probniPodaci"]);

export function provjeriOpis(o) {
  const greske = Object.keys(o).filter((k) => !POLJA.has(k)).map((k) => `nepoznato polje „${k}”`);
  for (const k of ["uzor", "nas"]) if (!o[k]?.adresa) greske.push(`${k}.adresa nedostaje`);
  for (const x of [...(o.odstupanja ?? []), ...(o.omotaci ?? []), ...(o.preskoci ?? [])]) if (!x.razlog) greske.push(`nedostaje razlog: ${JSON.stringify(x)}`);
  for (const x of o.odstupanja ?? []) if (!x.svojstvo) greske.push(`odstupanje treba svojstvo: ${JSON.stringify(x)}`);
  for (const x of [...(o.omotaci ?? []), ...(o.preskoci ?? [])]) if (!x.selektor) greske.push(`nedostaje selektor: ${JSON.stringify(x)}`);
  if (o.probniPodaci !== undefined && o.probniPodaci !== false && !(Array.isArray(o.probniPodaci) && o.probniPodaci.length > 0 && o.probniPodaci.every((x) => (typeof x === "string" ? x.trim().length > 1 : x?.selektor || x?.datoteka)))) greske.push("probniPodaci: popis tekstova, { selektor } ili { datoteka }, ili false kad se provjera namjerno ne radi");
  for (const k of Object.keys(o.granice ?? {})) if (!(k in GRANICE)) greske.push(`nepoznata granica „${k}”`);
  for (const s of o.stanja ?? []) for (const [radnja] of [...(s.koraci ?? []), ...(s.koraciNas ?? [])]) if (!Object.hasOwn(Strana.koraci, radnja)) greske.push(`nepoznat korak „${radnja}” u stanju „${s.ime}”`);
  return greske;
}

/** Najviše `n` poslova odjednom, bez obzira na to tko ih zadaje. Svaki par ima svoje stranice, pa ne utječu jedan na drugi. */
function brana(n) {
  const cekaju = [];
  let slobodno = n;
  return async (posao) => {
    if (slobodno > 0) slobodno--; else await new Promise((r) => { cekaju.push(r); });
    try { return await posao(); } finally { if (cekaju.length > 0) cekaju.shift()(); else slobodno++; }
  };
}

/** Jedan par stranica traži oko 700 MB, a na slabijem računalu slobodna memorija je uža od broja jezgri. */
const zadaniBroj = () => Math.max(1, Math.min(cpus().length, 8, Math.floor(freemem() / 7e8)));

/** Aplikacija ima i svoje animacije; uspoređuju se samo one s prefiksom uzora. */
const samoNase = (sve, kljuc) => (kljuc ? Object.fromEntries(Object.entries(sve).filter(([ime]) => ime.startsWith(`${kljuc}-`))) : sve);

/**
 * @param {any} opis  sadržaj *.usporedba.json
 * @param {{ preglednik: import("@playwright/test").Browser, javi?: (redak: string) => void, poslova?: number, temeljito?: boolean }} alat
 */
export async function usporedi(opis, alat) {
  const strane = [];
  try {
    for (const k of ["uzor", "nas"]) strane.push(await pripremiAdresu(opis[k]));
    return await usporediAdrese({ ...opis, uzor: { ...opis.uzor, adresa: strane[0].adresa }, nas: { ...opis.nas, adresa: strane[1].adresa } }, alat);
  } finally { for (const s of strane) await s.zatvori(); }
}

async function usporediAdrese(opis, { preglednik, javi = () => {}, poslova = zadaniBroj(), temeljito = false }) {
  const o = { korijeni: [["body", "body"]], sirine: [1440, 1250, 1050, 400], teme: ["dark", "light"], stanja: [], odstupanja: [], omotaci: [], nazivi: {}, preskoci: [], istrazi: true, najmanje: 30, ...opis };
  const granice = { ...GRANICE, ...o.granice };
  const sat = o.vrijeme ? Date.parse(o.vrijeme) : Date.now();
  const zbirka = new Zbirka();
  const iskoristeno = new Set();
  const nedosegnuto = new Map();
  const zbroj = { parova: 0, mjerenja: 0, koraka: 0, korijeni: new Set() };
  const funkcije = new Map();
  let najmanje = Infinity;
  const nije = (sto, gdje) => { if (!nedosegnuto.has(sto)) nedosegnuto.set(sto, new Set()); nedosegnuto.get(sto).add(gdje); };
  const probni = [];
  const otvori = (u) => Par.otvori({ preglednik, o, u, sat, zbroj, funkcije, probni });
  const prijavi = (u) => (razlike, gdje) => {
    const ostalo = primijeniOdstupanja(razlike, o.odstupanja, iskoristeno);
    zbirka.dodaj(ostalo, `${ime(u)}, ${gdje}`);
    return ostalo;
  };
  const ime = (u) => `${u.sirina} ${u.tema}${u.mirno ? " smanjeno kretanje" : ""}`;

  // Smanjeno kretanje mjeri se na prvoj širini: pravila za njega ne ovise o širini.
  const uvjeti = [...o.sirine.flatMap((sirina) => o.teme.map((tema) => ({ sirina, tema, mirno: false }))), ...o.teme.map((tema) => ({ sirina: o.sirine[0], tema, mirno: true }))];
  // Puno istraživanje na najširem i najužem zaslonu; ostale širine i teme prolaze sva nađena stanja.
  const puni = !o.istrazi ? [] : temeljito ? uvjeti : [uvjeti[0], o.sirine.length > 1 ? uvjeti.find((u) => u.sirina === o.sirine.at(-1) && u.tema === o.teme.at(-1)) : null].filter(Boolean);
  const pokrivenosti = [];
  const mjesto = brana(poslova);

  const zadanaStanja = (u) => [{ ime: "početno", koraci: [] }, ...o.stanja].filter((s) => !s.sirine || s.sirine.includes(u.sirina)).map((stanje) => async () => {
    let par = null;
    try {
      par = await otvori(u);
      const koraci = stanje.koraci ?? [];
      const nasi = stanje.koraciNas ?? koraci;
      if (koraci.length !== nasi.length) throw new Nedosegnuto("koraci i koraciNas nemaju isti broj koraka");
      let razlika = prijavi(u)(await par.usporedi(), "početno").length;
      if (koraci.length === 0) {
        najmanje = Math.min(najmanje, par.a.vidljivih, par.b.vidljivih);
        for (const t of par.a.konzola) if (t.startsWith("nije učitano")) nije(`uzor: ${t}`, ime(u)); else javi(`${ime(u)}: uzor sam javlja: ${t.slice(0, 160)}`);
        const [a, b] = [await par.A.animacije(), await par.B.animacije()];
        razlika += prijavi(u)(usporediAnimacije(a.nadjene, samoNase(b.nadjene, o.kljuc), o.kljuc), "pravila").length;
        for (const [strana, x] of [["uzora", a], ["našeg zaslona", b]]) for (const list of x.necitljivi) nije(`@keyframes ${strana}: stilski list ${list.split("/").pop()} nije čitljiv`, ime(u));
      }
      // Nakon svakog koraka, ne samo na kraju: pogrešan međukorak inače prođe ako se kraj poklopi.
      for (const [i, korak] of koraci.entries()) {
        const neuspjeh = await par.korak(korak, nasi[i]);
        razlika += prijavi(u)(await par.usporedi({ radnja: korak.join(" "), neuspjeh }), stanje.ime).length;
        // Nakon koraka koji kod nas radi drugo, svi ostali bi samo ponavljali istu razliku.
        if ((neuspjeh || par.promjena[0] !== par.promjena[1]) && i < koraci.length - 1) { nije(`${stanje.ime}: koraci nakon „${korak.join(" ")}”, jer se zasloni ondje razilaze`, ime(u)); break; }
      }
      javi(`${ime(u)}, ${stanje.ime}: ${razlika === 0 ? "bez razlika" : `${razlika} razlika`}`);
    } catch (e) {
      if (!(e instanceof Nedosegnuto) && !/closed|smiruje|Timeout/i.test(e.message)) throw e;
      nije(`${stanje.ime}: ${e.message.split("\n")[0]}`, ime(u));
      javi(`${ime(u)}, ${stanje.ime}: nije dosegnuto`);
    } finally { await par?.zatvori(); }
  });

  if (!o.probniPodaci) { if (o.probniPodaci !== false) nije("probni podaci uzora: opis nema polje probniPodaci", "sve"); } else {
    for (const x of o.probniPodaci) if (typeof x === "string") probni.push(x.replace(/\s+/g, " ").trim()); else if (x.datoteka) probni.push(...JSON.parse(readFileSync(isAbsolute(x.datoteka) ? x.datoteka : join(REPO, x.datoteka), "utf8")));
    const mjesta = o.probniPodaci.filter((x) => x.selektor);
    if (mjesta.length > 0) try {
      const par = await otvori(uvjeti[0]);
      try { for (const { selektor } of mjesta) { const t = await par.A.tekstovi(selektor); if (t.length === 0) nije(`probni podaci uzora: „${selektor}” na uzoru ne daje tekst`, "sve"); probni.push(...t); } } finally { await par.zatvori(); }
    } catch (e) { nije(`probni podaci uzora: ${String(e.message).split("\n")[0]}`, "sve"); }
  }

  await Promise.all([
    ...uvjeti.flatMap(zadanaStanja).map(mjesto),
    ...puni.map(async (u) => {
      const p = new Pokrivenost();
      pokrivenosti.push(p);
      await istrazi({ otvori: () => otvori(u), prijavi: prijavi(u), p, granice, preskoci: o.preskoci, radnika: poslova, mjesto, javi: (t) => javi(`${ime(u)}: ${t}`) });
      for (const x of p.nedosegnuto) nije(x, ime(u));
      for (const x of p.prekidi) nije(`istraživanje je stalo na granici: ${x}`, ime(u));
      javi(`${ime(u)}: ispitano ${p.ispitane.size} kontrola, ${p.stanja.length} stanja, ${p.radnji} radnji`);
    }),
  ]);

  // Od stanja koja otvara isti oblik kontrole na istom mjestu (npr. redak popisa) na ostale širine ide po jedno.
  const svaStanja = new Map(pokrivenosti.flatMap((p) => p.stanja).map((s) => [JSON.stringify(s.put), s]));
  const stanja = [...new Map([...svaStanja.values()].reverse().map((s) => [JSON.stringify(s.put.map((k) => [k.radnja, k.skupina])), s])).values()].reverse();
  await Promise.all(uvjeti.filter((u) => !puni.includes(u)).map((u) => mjesto(async () => {
    if (stanja.length === 0) return;
    const p = new Pokrivenost();
    const nema = await ponovi({ otvori: () => otvori(u), prijavi: prijavi(u), stanja, p });
    for (const x of p.nedosegnuto) nije(x, ime(u));
    javi(`${ime(u)}: ponovljeno ${stanja.length - nema} od ${stanja.length} stanja${nema > 0 ? `; ${nema} na ovoj širini nema` : ""}`);
  })));

  // Prazna ili pogrešna stranica ne smije proći kao jednaka.
  if (najmanje < o.najmanje) nije(`uspoređeno je premalo: ${najmanje} vidljivih elemenata, a očekuje se barem ${o.najmanje}`, "početno");
  o.korijeni.forEach(([a], i) => { if (!zbroj.korijeni.has(i)) nije(`korijen „${a}” nije nađen ni u jednom stanju`, "sve"); });
  const ispitane = new Map(pokrivenosti.flatMap((p) => [...p.ispitane]));
  const preskocene = new Map(pokrivenosti.flatMap((p) => [...p.preskocene]).filter(([k]) => !ispitane.has(k)));
  for (const { opis: k, razlog } of preskocene.values()) if (razlog !== "isti oblik" && !razlog.startsWith("izuzeto")) nije(`kontrola ${k}: ${razlog}`, "istraživanje");
  // Skripte iz kojih se nije izvela nijedna imenovana funkcija nisu dio ovog zaslona.
  const skripte = new Map();
  for (const [kljuc, izvedena] of funkcije) {
    const [skripta, funkcija] = kljuc.split(": ");
    const z = skripte.get(skripta) ?? skripte.set(skripta, { skripta, izvedeno: 0, neizvedene: [] }).get(skripta);
    if (izvedena) z.izvedeno++; else z.neizvedene.push(funkcija);
  }
  return {
    broj: zbirka.broj, redci: zbirka.redci(), parova: zbroj.parova, mjerenja: zbroj.mjerenja, koraka: zbroj.koraka, kombinacija: uvjeti.length,
    neiskoristeno: o.odstupanja.filter((_, i) => !iskoristeno.has(i)),
    nedosegnuto: [...nedosegnuto].map(([sto, gdje]) => `${sto} [${[...gdje].slice(0, 2).join("; ")}${gdje.size > 2 ? ` i još ${gdje.size - 2}` : ""}]`),
    probnih: o.probniPodaci === false ? null : new Set(probni).size,
    pokrivenost: { istrazeno: puni.length > 0, ispitano: ispitane.size, stanja: svaStanja.size, ponovljena: stanja.length, tabova: pokrivenosti.reduce((z, p) => z + p.tabova, 0), tipke: [...new Set(pokrivenosti.flatMap((p) => [...p.tipke]))], istiOblik: [...preskocene.values()].filter((x) => x.razlog === "isti oblik").length, izuzeto: [...preskocene.values()].filter((x) => x.razlog.startsWith("izuzeto")).map((x) => `${x.opis} (${x.razlog})`), skripte: [...skripte.values()].sort((a, b) => (a.skripta < b.skripta ? -1 : 1)) },
  };
}

/**
 * Preglednik iz varijable UZOR_PREGLEDNIK (putanja izvršne datoteke), inače onaj koji je preuzeo Playwright,
 * inače instalirani Chrome ili Edge.
 */
export async function pokreniPreglednik() {
  const { chromium } = createRequire(join(REPO, "package.json"))("@playwright/test");
  // Djelomično ponovno crtanje ostavlja drukčiji piksel na rubu, ovisno o tome što je prije bilo nacrtano.
  const args = ["--disable-smooth-scrolling", "--disable-partial-raster"];
  const zadani = process.env.UZOR_PREGLEDNIK;
  if (zadani) return chromium.launch({ executablePath: zadani, args });
  if (existsSync(chromium.executablePath())) return chromium.launch({ args });
  for (const channel of ["chrome", "msedge"]) { try { return await chromium.launch({ channel, args }); } catch { /* sljedeći */ } }
  throw new Error("nema preglednika: pokreni „pnpm exec playwright install chromium” ili postavi UZOR_PREGLEDNIK na putanju Chromiuma");
}

/** Završni redak: riječ „jednako” smije stajati samo kad je sve doista izmjereno. */
export function zakljucak(r) {
  const probni = r.probnih === null ? ", provjera probnih podataka isključena" : r.probnih === undefined ? "" : `, probnih podataka na popisu: ${r.probnih}`;
  const mjereno = `${r.kombinacija} kombinacija, ${r.mjerenja} mjerenja, ${r.koraka} koraka, ${r.parova} parova elemenata${probni}`;
  if (r.broj > 0) return { izlaz: 1, tekst: `usporedba: ${r.broj} razlika${r.nedosegnuto.length > 0 ? `, a ${r.nedosegnuto.length} stvari nije izmjereno` : ""} (${mjereno})` };
  if (r.nedosegnuto.length > 0) return { izlaz: 3, tekst: `usporedba: NIJE POTPUNA. U izmjerenom nema razlika, ali ${r.nedosegnuto.length} stvari nije izmjereno (${mjereno})` };
  if (!r.pokrivenost.istrazeno) return { izlaz: 3, tekst: `usporedba: NIJE POTPUNA. U zadanim stanjima nema razlika, ali kontrole nisu istražene (${mjereno})` };
  return { izlaz: 0, tekst: `usporedba: jednako u svemu što je izmjereno, 0 razlika (${mjereno})` };
}

async function naredba([putanja, ...ostalo]) {
  const zastavica = (ime) => { const i = ostalo.indexOf(`--${ime}`); return i < 0 ? null : (ostalo[i + 1] ?? "").split(",").map((x) => x.trim()); };
  if (!putanja || putanja.startsWith("--")) { console.error("Nedostaje putanja opisa (*.usporedba.json)."); return 2; }
  const opis = JSON.parse(readFileSync(putanja, "utf8"));
  const greske = provjeriOpis(opis);
  if (greske.length > 0) { for (const g of greske) console.error(`usporedba: ${g}`); return 2; }
  if (zastavica("sirine")) opis.sirine = zastavica("sirine").map(Number);
  if (zastavica("teme")) opis.teme = zastavica("teme");
  if (zastavica("stanja")) opis.stanja = (opis.stanja ?? []).filter((s) => zastavica("stanja").includes(s.ime));
  if (ostalo.includes("--bez-istrazivanja")) opis.istrazi = false;
  const poslova = zastavica("poslova");
  const preglednik = await pokreniPreglednik();
  const pocetak = Date.now();
  try {
    const r = await usporedi(opis, { preglednik, javi: (t) => console.error(t), temeljito: ostalo.includes("--temeljito"), ...(poslova ? { poslova: Number(poslova[0]) } : {}) });
    const granica = ostalo.includes("--sve") ? Infinity : 80;
    const ispisi = (redci, najvise, uvod = "") => { for (const x of redci.slice(0, najvise)) console.log(`${uvod}${x}`); if (redci.length > najvise) console.log(`… i još ${redci.length - najvise}; sve s --sve`); };
    ispisi(r.redci, granica);
    for (const x of r.neiskoristeno) console.log(`odstupanje se više ne pojavljuje: ${JSON.stringify(x)}`);
    ispisi(r.nedosegnuto, Math.min(granica, 25) === 25 ? 25 : Infinity, "nije izmjereno: ");
    const p = r.pokrivenost;
    if (p.istrazeno) {
      console.log(`pokrivenost: ${p.ispitano} kontrola, ${p.stanja} stanja (${p.ponovljena} i na ostalim širinama i temama), tipka Tab ${p.tabova} puta, ostale tipke: ${p.tipke.join(" ")}; preskočeno ${p.istiOblik} kontrola istog oblika i ${p.izuzeto.length} izuzetih`);
      for (const x of p.izuzeto) console.log(`  izuzeto: ${x}`);
      const redom = p.skripte.filter((x) => x.izvedeno > 0);
      if (redom.length > 0) console.log(`izvedene funkcije uzora: ${redom.map((x) => `${x.skripta} ${x.izvedeno}/${x.izvedeno + x.neizvedene.length}${x.neizvedene.length > 0 ? ` (nisu: ${x.neizvedene.sort().slice(0, granica === Infinity ? undefined : 8).join(", ")}${x.neizvedene.length > 8 && granica !== Infinity ? " …" : ""})` : ""}`).join("; ")}`);
      const nijedna = p.skripte.length - redom.length;
      if (nijedna > 0) console.log(`skripte uzora iz kojih se ništa nije izvelo: ${nijedna}${granica === Infinity ? ` (${p.skripte.filter((x) => x.izvedeno === 0).map((x) => x.skripta).join(", ")})` : ""}`);
    }
    const { izlaz, tekst } = zakljucak(r);
    console.log(`${tekst}, ${Math.round((Date.now() - pocetak) / 1000)} s`);
    return izlaz;
  } finally { await preglednik.close(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await naredba(process.argv.slice(2));
