// pnpm uzor:usporedi <opis.usporedba.json> | --svi
//   [--sirine 1440,400] [--teme light] [--stanja "ime,ime"] [--bez-istrazivanja] [--temeljito] [--poslova 4]
//   [--preglednik chromium|firefox|webkit] [--izvjestaj <mapa>] [--sve] [--bez-izgradnje]
// Otvara uzor i naš zaslon, na obje strane radi isto i ispisuje samo razlike.
// Izlaz: 0 jednako u izmjerenom, 1 ima razlika, 2 neispravan opis, 3 usporedba nije potpuna.
// Upute i primjer opisa: scripts/css-uzora/README.md
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { cpus, freemem } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { jeNasa, pokreniAplikaciju } from "./aplikacija.mjs";
import { GRANICE, Pokrivenost, istrazi, ponovi } from "./istrazi.mjs";
import { Mapa, ispis, ocisti, porijeklo, sha, verzija } from "./izvjestaj.mjs";
import { Nedosegnuto, Par, nakonPada, preglednikPao } from "./par.mjs";
import { Zbirka, poredana, primijeniOdstupanja, usporediAnimacije } from "./stablo.mjs";
import { REPO, Strana, pripremiAdresu } from "./strana.mjs";

const POLJA = new Set(["uzor", "nas", "korijeni", "sirine", "teme", "stanja", "odstupanja", "omotaci", "nazivi", "kljuc", "istrazi", "preskoci", "granice", "najmanje", "vrijeme", "probniPodaci", "ocekivaniOdgovori"]);

const rijec = (x) => typeof x === "string" && x.trim() !== "";
/** Hvata li selektor cijeli korijen (`*`, `body`, sam korijen ili sve u njemu); odstupanje s „*” tada bi prihvatilo sve. */
const cijeliKorijen = (selektor, korijeni) => selektor.split(",").map((s) => s.trim().replace(/\s+/g, " ").replace(/(?: ?> ?| )\*$/, "").replace(/^(html|:root)(?: ?> ?| )(?=body$)/, "")).some((s) => ["*", "html", ":root", "body", ...korijeni.flat()].includes(s));

/** Skripte i popisi iz opisa smiju biti samo u repou ili uz sam opis. */
const unutra = (putanja, mape) => mape.some((m) => { const r = relative(resolve(m), resolve(REPO, putanja)); return r !== "" && !r.startsWith("..") && !isAbsolute(r); });

/** Očekivani odgovor je točno jedan zahtjev: bez zamjenskih znakova, bez tuđeg poslužitelja i uvijek s razlogom. */
function provjeriOdgovore(popis) {
  if (!Array.isArray(popis)) return ["ocekivaniOdgovori: potreban je popis"];
  const vidjeni = new Set();
  return popis.flatMap((x) => {
    const kod = JSON.stringify([x?.metoda, x?.putanja, x?.status]);
    const greske = [
      /^(GET|HEAD|POST|PUT|PATCH|DELETE)$/.test(x?.metoda) ? "" : "metoda (npr. GET)",
      rijec(x?.putanja) && /^\/(?!\/)[^\s*{}#]*$/.test(x.putanja) ? "" : "točna putanja od / bez zamjenskih znakova",
      Number.isInteger(x?.status) && x.status >= 400 && x.status <= 599 ? "" : "status od 400 do 599",
      rijec(x?.razlog) ? "" : "razlog",
      ...Object.keys(x ?? {}).filter((k) => !["metoda", "putanja", "status", "razlog"].includes(k)).map((k) => `bez polja „${k}”`),
      vidjeni.has(kod) ? "samo jedan unos za isti odgovor" : "",
    ].filter(Boolean).map((sto) => `očekivani odgovor treba ${sto}: ${JSON.stringify(x)}`);
    vidjeni.add(kod);
    return greske;
  });
}

/** @param {any} o  @param {string} [mapaOpisa]  mapa u kojoj je datoteka opisa */
export function provjeriOpis(o, mapaOpisa = REPO) {
  const greske = Object.keys(o).filter((k) => !POLJA.has(k)).map((k) => `nepoznato polje „${k}”`);
  for (const k of ["uzor", "nas"]) if (!o[k]?.adresa) greske.push(`${k}.adresa nedostaje`);
  for (const x of [...(o.odstupanja ?? []), ...(o.omotaci ?? []), ...(o.preskoci ?? [])]) for (const k of ["selektor", "razlog"]) if (!rijec(x?.[k])) greske.push(`nedostaje ${k}: ${JSON.stringify(x)}`);
  // Gotova izgradnja skraćuje imena klasa iz *.module.css, pa bi takav selektor vrijedio samo u razvojnom načinu.
  const nasi = [...(o.odstupanja ?? []), ...(o.omotaci ?? []), ...(o.preskoci ?? [])].map((x) => x?.selektor);
  for (const x of [...nasi, o.nas?.cekaj, ...(Array.isArray(o.korijeni) ? o.korijeni.map((k) => k?.[1]) : []), ...(o.stanja ?? []).flatMap((s) => (s.koraciNas ?? []).map((k) => k?.[1]))]) if (/\[\s*class\s*[*^$|~]?=/.test(x)) greske.push(`selektor preko imena klase ne vrijedi na gotovoj izgradnji; koristi data-atribut, ulogu ili aria: ${x}`);
  for (const x of o.odstupanja ?? []) if (!rijec(x?.svojstvo)) greske.push(`odstupanje treba svojstvo: ${JSON.stringify(x)}`); else if (x.svojstvo.trim() === "*" && rijec(x.selektor) && cijeliKorijen(x.selektor, Array.isArray(o.korijeni) ? o.korijeni : [])) greske.push(`odstupanje „*” na cijelom korijenu prihvatilo bi svaku razliku: ${JSON.stringify(x)}`);
  if (o.probniPodaci !== undefined && o.probniPodaci !== false && !(Array.isArray(o.probniPodaci) && o.probniPodaci.length > 0 && o.probniPodaci.every((x) => (typeof x === "string" ? x.trim().length > 1 : x?.selektor || x?.datoteka)))) greske.push("probniPodaci: popis tekstova, { selektor } ili { datoteka }, ili false kad se provjera namjerno ne radi");
  for (const p of [o.uzor?.priprema, o.nas?.priprema, ...(Array.isArray(o.probniPodaci) ? o.probniPodaci.map((x) => x?.datoteka) : [])]) if (p !== undefined && !(typeof p === "string" && unutra(p, [REPO, mapaOpisa]))) greske.push(`putanja izlazi iz repoa i iz mape opisa: ${p}`);
  if (o.ocekivaniOdgovori !== undefined) greske.push(...provjeriOdgovore(o.ocekivaniOdgovori));
  // Opseg bez ijedne širine, teme ili korijena, ili s granicom 0, ne bi izmjerio ništa.
  for (const k of ["korijeni", "sirine", "teme"]) if (o[k] !== undefined && !(Array.isArray(o[k]) && o[k].length > 0)) greske.push(`${k}: potreban je barem jedan`);
  for (const [k, v] of [["najmanje", o.najmanje], ...Object.entries(o.granice ?? {})]) if (v !== undefined && !(Number.isInteger(v) && v >= 1)) greske.push(`${k}: potreban je cijeli broj od 1 naviše`);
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
 * @param {{ preglednik: import("@playwright/test").Browser, javi?: (redak: string) => void, poslova?: number, temeljito?: boolean, mjesto?: any, mapa?: Mapa | null }} alat
 */
export async function usporedi(opis, alat) {
  const strane = [];
  try {
    for (const k of ["uzor", "nas"]) strane.push(await pripremiAdresu(opis[k]));
    const r = await usporediAdrese({ ...opis, uzor: { ...opis.uzor, adresa: strane[0].adresa }, nas: { ...opis.nas, adresa: strane[1].adresa } }, alat);
    return { ...r, porijeklo: { uzor: await porijeklo(opis.uzor, strane[0].otisak()), nas: await porijeklo(opis.nas, strane[1].otisak()) } };
  } finally { for (const s of strane) await s.zatvori(); }
}

async function usporediAdrese(opis, { preglednik, javi = () => {}, poslova = zadaniBroj(), temeljito = false, mjesto = brana(poslova), mapa = null }) {
  const o = { korijeni: [["body", "body"]], sirine: [1440, 1250, 1050, 400], teme: ["dark", "light"], stanja: [], odstupanja: [], omotaci: [], nazivi: {}, preskoci: [], ocekivaniOdgovori: [], istrazi: true, najmanje: 30, ...opis };
  const granice = { ...GRANICE, ...o.granice };
  const sat = o.vrijeme ? Date.parse(o.vrijeme) : Date.now();
  const zbirka = new Zbirka();
  const iskoristeno = new Map();
  const prihvaceno = new Zbirka();
  const nedosegnuto = new Map();
  const zbroj = { parova: 0, mjerenja: 0, koraka: 0, korijeni: new Set(), izvan: new Set() };
  const funkcije = new Map();
  const dogodilo = new Set();
  let najmanje = Infinity;
  const nije = (sto, gdje) => { if (!nedosegnuto.has(sto)) nedosegnuto.set(sto, new Set()); nedosegnuto.get(sto).add(gdje); };
  const probni = [];
  const otvori = (u) => Par.otvori({ preglednik, o, u, sat, zbroj, funkcije, probni, dogodilo });
  const prijavi = (u) => async (razlike, gdje, par) => {
    const ostalo = primijeniOdstupanja(razlike, o.odstupanja, iskoristeno);
    prihvaceno.dodaj(razlike.filter((r) => !ostalo.includes(r)), `${ime(u)}, ${gdje}`);
    if (zbirka.dodaj(ostalo, `${ime(u)}, ${gdje}`) > 0) await mapa?.dodaj(par, `${ime(u)}, ${gdje}`);
    return ostalo;
  };
  const ime = (u) => `${u.sirina} ${u.tema}${u.mirno ? " smanjeno kretanje" : ""}`;

  // Smanjeno kretanje mjeri se na prvoj širini: pravila za njega ne ovise o širini.
  const uvjeti = [...o.sirine.flatMap((sirina) => o.teme.map((tema) => ({ sirina, tema, mirno: false }))), ...o.teme.map((tema) => ({ sirina: o.sirine[0], tema, mirno: true }))];
  // Puno istraživanje na najširem i najužem zaslonu; ostale širine i teme prolaze sva nađena stanja.
  const puni = !o.istrazi ? [] : temeljito ? uvjeti : [uvjeti[0], o.sirine.length > 1 ? uvjeti.find((u) => u.sirina === o.sirine.at(-1) && u.tema === o.teme.at(-1)) : null].filter(Boolean);
  const pokrivenosti = [];

  /** Još jedan pokušaj samo kad je pao preglednik; `zadnji` kaže da poslije njega više nema novog. */
  const uporno = async (posao) => { try { return await posao(false); } catch (e) { if (!preglednikPao(e)) throw e; await nakonPada(); return posao(true); } };
  const zadanaStanja = (u) => [{ ime: "početno", koraci: [] }, ...o.stanja].filter((s) => !s.sirine || s.sirine.includes(u.sirina)).map((stanje) => async (zadnji) => {
    let par = null;
    try {
      par = await otvori(u);
      if (par.B.razvojna) nije("naš zaslon je u razvojnom načinu, a to nije dokaz: usporedi gotovu izgradnju (next build + next start)", "sve");
      const koraci = stanje.koraci ?? [];
      const nasi = stanje.koraciNas ?? koraci;
      if (koraci.length !== nasi.length) throw new Nedosegnuto("koraci i koraciNas nemaju isti broj koraka");
      let razlika = (await prijavi(u)(await par.usporedi(), "početno", par)).length;
      if (koraci.length === 0) {
        najmanje = Math.min(najmanje, par.a.vidljivih, par.b.vidljivih);
        for (const t of par.a.konzola) if (t.startsWith("nije učitano")) nije(`uzor: ${t}`, ime(u)); else javi(`${ime(u)}: uzor sam javlja: ${t.slice(0, 160)}`);
        const [a, b] = [await par.A.animacije(), await par.B.animacije()];
        // Isto što i provjera opisa, ali za selektor kojem se tek na stranici vidi da hvata sve.
        for (const k of [...await par.A.stabla(), ...await par.B.stabla()]) if (k) for (const [i, x] of o.odstupanja.entries()) if (x.svojstvo === "*" && (k.odstupanja.includes(i) || (k.djeca.length > 1 && k.djeca.every((d) => d.odstupanja.includes(i))))) nije(`odstupanje „${x.selektor}” sa svojstvom „*” hvata cijeli korijen`, ime(u));
        razlika += (await prijavi(u)(usporediAnimacije(a.nadjene, samoNase(b.nadjene, o.kljuc), o.kljuc), "pravila", par)).length;
        for (const [strana, x] of [["uzora", a], ["našeg zaslona", b]]) for (const list of x.necitljivi) nije(`@keyframes i :hover ${strana}: stilski list ${list.split("/").pop()} nije čitljiv`, ime(u));
      }
      // Nakon svakog koraka, ne samo na kraju: pogrešan međukorak inače prođe ako se kraj poklopi.
      for (const [i, korak] of koraci.entries()) {
        const neuspjeh = await par.korak(korak, nasi[i]);
        razlika += (await prijavi(u)(await par.usporedi({ radnja: korak.join(" "), neuspjeh }), stanje.ime, par)).length;
        // Nakon koraka koji kod nas radi drugo, svi ostali bi samo ponavljali istu razliku.
        if ((neuspjeh || par.promjena[0] !== par.promjena[1]) && i < koraci.length - 1) { nije(`${stanje.ime}: koraci nakon „${korak.join(" ")}”, jer se zasloni ondje razilaze`, ime(u)); break; }
      }
      javi(`${ime(u)}, ${stanje.ime}: ${razlika === 0 ? "bez razlika" : `${razlika} razlika`}`);
    } catch (e) {
      if (!zadnji && (await par?.pao(e) ?? preglednikPao(e))) throw new Error("browser has been closed");
      if (!(e instanceof Nedosegnuto) && !/closed|smiruje|Timeout/i.test(e.message)) throw e;
      nije(`${stanje.ime}: ${e.message.split("\n")[0]}`, ime(u));
      javi(`${ime(u)}, ${stanje.ime}: nije dosegnuto`);
    } finally { await par?.zatvori().catch(() => {}); }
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
    ...uvjeti.flatMap(zadanaStanja).map((posao) => mjesto(() => uporno(posao))),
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
  const nemaIh = [];
  const misNa = puni.map(ime);
  await Promise.all(uvjeti.filter((u) => !puni.includes(u)).map((u) => mjesto(async () => {
    if (puni.length === 0) return;
    let p = null;
    let nema = 0;
    try { nema = await uporno(() => { p = new Pokrivenost(); return ponovi({ otvori: () => otvori(u), prijavi: prijavi(u), stanja, p, granice }); }); } catch (e) {
      if (!preglednikPao(e)) throw e;
      nije("ponavljanje nađenih stanja: preglednik je dvaput pao", ime(u));
      return;
    }
    for (const x of p.nedosegnuto) nije(x, ime(u));
    for (const x of p.prekidi) nije(`istraživanje je stalo na granici: ${x}`, ime(u));
    misNa.push(ime(u));
    if (nema > 0) nemaIh.push(`${ime(u)} ${nema}`);
    javi(`${ime(u)}: ponovljeno ${stanja.length - nema} od ${stanja.length} stanja${nema > 0 ? `; ${nema} na ovoj širini nema` : ""}`);
  })));

  const odgovor = (x) => `${x.metoda} ${x.putanja} ${x.status}`;
  zbirka.dodaj(o.ocekivaniOdgovori.filter((_, i) => !dogodilo.has(i)).map((x) => ({ vrsta: "konzola", uzor: null, nas: null, svojstvo: "očekivani odgovor se nije dogodio", prije: odgovor(x), poslije: "(nema)" })), "sve");
  // Prazna ili pogrešna stranica ne smije proći kao jednaka.
  if (najmanje < o.najmanje) nije(`uspoređeno je premalo: ${najmanje} vidljivih elemenata, a očekuje se barem ${o.najmanje}`, "početno");
  o.korijeni.forEach(([a], i) => { if (!zbroj.korijeni.has(i)) nije(`korijen „${a}” nije nađen ni u jednom stanju`, "sve"); });
  const ispitane = new Map(pokrivenosti.flatMap((p) => [...p.ispitane]));
  const preskocene = new Map(pokrivenosti.flatMap((p) => [...p.preskocene]).filter(([k]) => !ispitane.has(k)));
  // Ista kontrola (tekst, mjesto i vrsta radnje) ispitana je dok je bila vidljiva, a skrivena je samo s drugim podatkom,
  // npr. „Sesija 3” koja u suženom popisu vodi na drugi redni broj.
  const srodne = new Set(pokrivenosti.flatMap((p) => [...p.srodne]));
  const drugiPodatak = [...preskocene.values()].filter((x) => /^(nije vidljiva|iza otvorenog)/.test(x.razlog) && srodne.has(x.srodna));
  for (const { opis: k, razlog, srodna } of preskocene.values()) if (!razlog.startsWith("izuzeto") && !drugiPodatak.some((x) => x.srodna === srodna && x.razlog === razlog)) nije(`kontrola ${k}: ${razlog}`, "istraživanje");
  for (const x of zbroj.izvan) nije(`${x}; navedi ga kao drugi par u korijeni ili u preskoci`, "sve");
  const prelaziSkupine = new Set(pokrivenosti.flatMap((p) => [...p.prelaziSkupine]));
  for (const [s, x] of new Map(pokrivenosti.flatMap((p) => [...p.prelaziManjka]))) if (!prelaziSkupine.has(s)) nije(`prelazak mišem preko ${x}`, "istraživanje");
  const prelasci = new Set(pokrivenosti.flatMap((p) => [...p.prelasci]));
  // Skripte iz kojih se nije izvela nijedna imenovana funkcija nisu dio ovog zaslona.
  const skripte = new Map();
  for (const [kljuc, izvedena] of funkcije) {
    const [skripta, funkcija] = kljuc.split(": ");
    const z = skripte.get(skripta) ?? skripte.set(skripta, { skripta, izvedeno: 0, neizvedene: [] }).get(skripta);
    if (izvedena) z.izvedeno++; else z.neizvedene.push(funkcija);
  }
  return {
    broj: zbirka.broj, redci: zbirka.redci(), parova: zbroj.parova, mjerenja: zbroj.mjerenja, koraka: zbroj.koraka, kombinacija: uvjeti.length, misNa, sirine: o.sirine, teme: o.teme,
    neiskoristeno: o.odstupanja.filter((_, i) => !iskoristeno.has(i)),
    prihvaceno: { broj: prihvaceno.broj, popis: [...iskoristeno].sort(([a], [b]) => a - b).map(([i, r]) => { const z = new Zbirka(); z.dodaj(r, ""); return { ...o.odstupanja[i], broj: z.broj }; }) },
    izuzeca: [...o.omotaci.map((x) => ["omotač", x]), ...o.preskoci.map((x) => ["preskočeno", x])].map(([sto, x]) => `${sto} ${x.selektor}: ${x.razlog}`).concat(o.ocekivaniOdgovori.map((x) => `očekivani odgovor ${odgovor(x)}: ${x.razlog}`)), korijeni: o.korijeni, nazivi: o.nazivi,
    nedosegnuto: [...nedosegnuto].map(([sto, gdje]) => `${sto} [${poredana(gdje).slice(0, 2).join("; ")}${gdje.size > 2 ? ` i još ${gdje.size - 2}` : ""}]`),
    probnih: o.probniPodaci === false ? null : new Set(probni).size,
    pokrivenost: { istrazeno: puni.length > 0, ispitano: ispitane.size, stanja: svaStanja.size, ponovljena: stanja.length, tabova: pokrivenosti.reduce((z, p) => z + p.tabova, 0), tipke: [...new Set(pokrivenosti.flatMap((p) => [...p.tipke]))], samoKlik: new Set(pokrivenosti.flatMap((p) => [...p.kratke])).size, nemaIh: [...nemaIh], pokusano: new Set(pokrivenosti.flatMap((p) => [...p.pokusane])).size, reagiralo: new Set(pokrivenosti.flatMap((p) => [...p.reagirale])).size, prelazaka: prelasci.size, prelaziUzorkom: new Set(pokrivenosti.flatMap((p) => [...p.prelaziUzorkom]).filter((k) => !prelasci.has(k))).size, drugiPodatak: drugiPodatak.map((x) => x.opis), izuzeto: [...preskocene.values()].filter((x) => x.razlog.startsWith("izuzeto")).map((x) => `${x.opis} (${x.razlog})`).concat([...new Map(pokrivenosti.flatMap((p) => [...p.prelaziIzuzeti])).values()]), skripte: [...skripte.values()].sort((a, b) => (a.skripta < b.skripta ? -1 : 1)) },
  };
}

const PREGLEDNICI = ["chromium", "firefox", "webkit"];
/** Mjerenja kojih u pojedinom pregledniku nema; ispisuju se uz dokaz. */
const NEMJERENO = { chromium: [], firefox: ["izvedene funkcije skripti uzora"], webkit: ["izvedene funkcije skripti uzora"] };

/** Kako pokrenuti preglednik: UZOR_PREGLEDNIK (putanja), Playwrightov, a za chromium i instalirani Chrome ili Edge. */
export function izborPreglednika(ime, { zadani, playwrightov, postoji }) {
  if (!PREGLEDNICI.includes(ime)) throw new Error(`nepoznat preglednik „${ime}”; može: ${PREGLEDNICI.join(", ")}`);
  // Djelomično ponovno crtanje ostavlja drukčiji piksel na rubu, ovisno o tome što je prije bilo nacrtano.
  const args = ime === "chromium" ? { args: ["--disable-smooth-scrolling", "--disable-partial-raster"] } : {};
  if (zadani) return [{ executablePath: zadani, ...args }];
  if (postoji(playwrightov)) return [args];
  return ime === "chromium" ? ["chrome", "msedge"].map((channel) => ({ channel, ...args })) : [];
}

/** Preglednik koji se nakon pada pokrene iznova, najviše `najvise` puta. Ostali kod od njega traži samo ovih pet radnji. */
export function otporan(prvi, pokreniNovi, najvise = 3) {
  let sada = Promise.resolve(prvi);
  let puta = 0;
  const uzmi = async () => {
    const moj = sada;
    const b = await moj;
    if (b.isConnected() || (moj === sada && puta >= najvise)) return b;
    // Više stranica primijeti isti pad; iznova ga pokreće samo prva.
    if (moj === sada) { puta++; sada = pokreniNovi(); }
    return sada;
  };
  return {
    newContext: async (o) => (await uzmi()).newContext(o), newPage: async () => (await uzmi()).newPage(),
    browserType: () => prvi.browserType(), version: () => prvi.version(), close: async () => (await sada).close(),
  };
}

export async function pokreniPreglednik(ime = "chromium") { return otporan(await pokreni(ime), () => pokreni(ime)); }

async function pokreni(ime) {
  const playwright = createRequire(join(REPO, "package.json"))("@playwright/test");
  const vrsta = playwright[ime];
  for (const opcije of izborPreglednika(ime, { zadani: process.env.UZOR_PREGLEDNIK, playwrightov: vrsta?.executablePath() ?? "", postoji: existsSync })) {
    try { return await vrsta.launch(opcije); } catch (e) { if (!opcije.channel) throw e; }
  }
  throw new Error(`nema preglednika ${ime}: pokreni „pnpm exec playwright install ${ime}” ili postavi UZOR_PREGLEDNIK na putanju izvršne datoteke`);
}

/** Svi opisi u repou, bez instaliranih paketa i izgrađenih mapa. */
export function nadjiOpise(mapa) {
  return readdirSync(mapa, { withFileTypes: true }).flatMap((x) => {
    if (x.isDirectory()) return x.name === "node_modules" || x.name.startsWith(".") ? [] : nadjiOpise(join(mapa, x.name));
    return x.name.endsWith(".usporedba.json") ? [join(mapa, x.name)] : [];
  }).sort();
}

/** Jedan izlaz za više zaslona: razlika je važnija od nepotpunog, a prazan popis nije uspjeh. */
export const skupniIzlaz = (izlazi) => (izlazi.length === 0 ? 3 : izlazi.includes(1) ? 1 : izlazi.includes(2) ? 2 : Math.max(...izlazi));

const ZASTAVICE = { "--sirine": 1, "--teme": 1, "--stanja": 1, "--poslova": 1, "--preglednik": 1, "--izvjestaj": 1, "--bez-istrazivanja": 0, "--temeljito": 0, "--sve": 0, "--svi": 0, "--bez-izgradnje": 0 };

/** @returns {{ putanje: string[], z: Record<string, string | true>, greske: string[] }} */
export function procitajNaredbu(ulaz) {
  const [putanje, z, greske] = [[], {}, []];
  for (let i = 0; i < ulaz.length; i++) {
    if (!ulaz[i].startsWith("--")) { putanje.push(ulaz[i]); continue; }
    if (!(ulaz[i] in ZASTAVICE)) { greske.push(`nepoznata zastavica ${ulaz[i]}`); continue; }
    const ime = ulaz[i].slice(2);
    if (ZASTAVICE[ulaz[i]] === 0) z[ime] = true; else if (ulaz[i + 1] === undefined || ulaz[i + 1].startsWith("--")) greske.push(`--${ime} traži vrijednost`); else z[ime] = ulaz[++i];
  }
  if (z.svi ? putanje.length > 0 : putanje.length !== 1) greske.push(z.svi ? "uz --svi ne ide putanja opisa" : "potrebna je jedna putanja opisa (*.usporedba.json) ili --svi");
  if (z.preglednik && !PREGLEDNICI.includes(z.preglednik)) greske.push(`nepoznat preglednik „${z.preglednik}”; može: ${PREGLEDNICI.join(", ")}`);
  if (z.sirine && !z.sirine.split(",").every((x) => Number(x) >= 200)) greske.push("--sirine traži brojeve od 200 naviše");
  if (z.teme && !z.teme.split(",").every((x) => ["dark", "light"].includes(x.trim()))) greske.push("--teme: dark, light");
  if (z.poslova && !(Number(z.poslova) >= 1)) greske.push("--poslova traži broj");
  return { putanje, z, greske };
}

/** Usporedba po jednom opisu, od čitanja datoteke do gotovog ispisa. */
async function jedan(putanja, z, { preglednik, mjesto, poslova, javi, mapa: odrediste, aplikacija }) {
  const pocetak = Date.now();
  const sadrzaj = readFileSync(putanja, "utf8");
  const opis = JSON.parse(sadrzaj);
  const greske = provjeriOpis(opis, dirname(resolve(putanja)));
  if (greske.length > 0) return { izlaz: 2, redci: greske.map((g) => `usporedba: ${g}`) };
  const popis = (t) => t.split(",").map((x) => x.trim());
  if (z.sirine) opis.sirine = popis(z.sirine).map(Number);
  if (z.teme) opis.teme = popis(z.teme);
  if (z.stanja) opis.stanja = (opis.stanja ?? []).filter((s) => popis(z.stanja).includes(s.ime));
  if (z["bez-istrazivanja"]) opis.istrazi = false;
  if (jeNasa(opis.nas.adresa)) {
    const pokrenuto = await aplikacija();
    opis.nas = { ...opis.nas, adresa: pokrenuto.osnova + opis.nas.adresa, pokrenuto };
  }
  const mapa = odrediste ? new Mapa(odrediste, preglednik) : null;
  const r = await usporedi(opis, { preglednik, javi, temeljito: z.temeljito === true, poslova, mjesto, mapa });
  // Suženo pokretanje služi za rad, ne za dokaz.
  const suzeno = ["sirine", "teme", "stanja"].filter((k) => z[k]).map((k) => `--${k} ${z[k]}`);
  if (suzeno.length > 0) r.nedosegnuto.push(`ostatak opsega: pokrenuto je samo uz ${suzeno.join(" ")}`);
  const { pokrenuto } = opis.nas;
  if (pokrenuto && !pokrenuto.izgradeno) r.nedosegnuto.push("naš zaslon iz ovog commita: uz --bez-izgradnje pokrenuta je ranija izgradnja");
  else if (pokrenuto && pokrenuto.stablo?.izmjena !== 0) r.nedosegnuto.push("naš zaslon iz čistog commita: izgrađen je s nespremljenim izmjenama");
  const ime = preglednik.browserType().name();
  r.dokaz = { repo: verzija(REPO)?.redak ?? "commit nije poznat (nije git)", uzor: r.porijeklo.uzor, nas: r.porijeklo.nas, opis: `${relative(REPO, putanja).startsWith("..") ? basename(putanja) : relative(REPO, putanja).replaceAll("\\", "/")}, sha256 ${sha(sadrzaj)}`, preglednik: `${ime} ${preglednik.version()}`, nemjereno: NEMJERENO[ime], trajanje: Math.round((Date.now() - pocetak) / 1000) };
  const gotovo = ispis(r, { sve: z.sve === true });
  mapa?.zavrsi(ispis(r, { sve: true }).redci);
  return { ...gotovo, r };
}

/** Greška u alatu, izgradnji ili poslužitelju nije razlika: usporedba nije potpuna. */
const uzPrekid = (posao) => posao().catch((e) => ({ izlaz: 3, redci: [ocisti(`usporedba: NIJE POTPUNA. ${String(e.message).trim().split("\n").slice(0, 12).join("\n")}`)] }));

async function naredba(ulaz) {
  const { putanje, z, greske } = procitajNaredbu(ulaz);
  if (greske.length > 0) { for (const g of greske) console.error(`usporedba: ${g}`); return 2; }
  const opisi = z.svi ? nadjiOpise(REPO) : [resolve(putanje[0])];
  if (opisi.length === 0) { console.log("usporedba: u repou nema nijednog *.usporedba.json, pa ništa nije uspoređeno"); return skupniIzlaz([]); }
  // Prekinuta usporedba ne smije ispisati nalaz: Playwright na SIGTERM samo zatvori preglednik, a ostatak bi nastavio.
  process.once("SIGTERM", () => process.exit(143));
  process.once("SIGINT", () => process.exit(130));
  process.once("SIGHUP", () => process.exit(129));
  const poslova = z.poslova ? Number(z.poslova) : zadaniBroj();
  const preglednik = await pokreniPreglednik(z.preglednik);
  // Jedna izgradnja za sve opise, i samo ako je neki od njih traži.
  let pokrenuta = null;
  const aplikacija = () => {
    // Stablo se čita prije izgradnje: do ispisa se može promijeniti.
    const stablo = verzija(REPO);
    return (pokrenuta ??= pokreniAplikaciju(REPO, { izgradi: !z["bez-izgradnje"], javi: (t) => console.error(t) }).then((x) => ({ ...x, stablo })));
  };
  try {
    const mjesto = brana(poslova);
    if (!z.svi) {
      const { izlaz, redci } = await uzPrekid(() => jedan(opisi[0], z, { preglednik, mjesto, poslova, javi: (t) => console.error(ocisti(t)), mapa: z.izvjestaj && resolve(z.izvjestaj), aplikacija }));
      console.log(redci.join("\n"));
      return izlaz;
    }
    // Dva zaslona odjednom dijele isti broj otvorenih stranica, pa memorija ne raste s brojem opisa.
    const red = brana(2);
    const izlazi = await Promise.all(opisi.map((putanja, i) => red(async () => {
      const ime = relative(REPO, putanja).replaceAll("\\", "/");
      const mapa = z.izvjestaj && join(resolve(z.izvjestaj), `${String(i + 1).padStart(2, "0")}-${basename(putanja, ".usporedba.json")}`);
      const ishod = await uzPrekid(() => jedan(putanja, z, { preglednik, mjesto, poslova, javi: (t) => console.error(ocisti(`${ime}: ${t}`)), mapa, aplikacija }));
      console.log(`${{ 0: "jednako  ", 1: "razlike  ", 2: "opis     ", 3: "nepotpuno" }[ishod.izlaz]} ${ime}: ${ishod.redci.at(-1)}`);
      return ishod.izlaz;
    })));
    const broj = (n) => izlazi.filter((x) => x === n).length;
    console.log(`ukupno ${izlazi.length} zaslona: ${broj(0)} jednako, ${broj(1)} s razlikama, ${broj(2) + broj(3)} nepotpuno ili s neispravnim opisom`);
    return skupniIzlaz(izlazi);
  } finally { await preglednik.close(); (await pokrenuta?.catch(() => null))?.zatvori(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await naredba(process.argv.slice(2));
