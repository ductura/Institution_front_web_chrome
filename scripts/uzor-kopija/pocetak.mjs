// Početni opis zaslona i popis svih odluka koje čekaju čovjeka.
// Popunjava se samo ono što se može izračunati; svaki razlog i svaka odluka ostaju prazni, pa provjera na njima pada.
// Iznimka su zamjene <html> i <body>: slijede iz ograde stila, pa im alat sam upisuje razlog.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, extname, join, posix } from "node:path";

import { izdvoji, zaIzdvojiti } from "./izdvoji.mjs";
import { MAPA, dohvati, procitajOpis, slozi } from "./kopija.mjs";
import { obidiVeze } from "./veze.mjs";

const TEKST = /\.(?:html|css|m?js|json|svg)$/;

/** Najmanji popis pravila za odabrane datoteke: cijela mapa kad je odabrano sve u njoj. */
export function sazmiPopis(odabrane, sve, mapa = "") {
  const u = (popis) => popis.filter((p) => p.startsWith(mapa));
  const ovdje = u(sve), moje = u(odabrane);
  if (moje.length === 0) return [];
  if (moje.length === ovdje.length && (moje.length > 1 || mapa === "")) return [mapa === "" ? "." : mapa.slice(0, -1)];
  const djeca = new Set(moje.map((p) => { const ostatak = p.slice(mapa.length), i = ostatak.indexOf("/"); return i < 0 ? ostatak : ostatak.slice(0, i + 1); }));
  return [...djeca].flatMap((d) => (d.endsWith("/") ? sazmiPopis(odabrane, sve, mapa + d) : [mapa + d]));
}

const zajednickaMapa = (putanje) => {
  let dijelovi = posix.dirname(putanje[0]).split("/");
  for (const p of putanje) { const d = p.split("/"); let i = 0; while (i < dijelovi.length && d[i] === dijelovi[i]) i += 1; dijelovi = dijelovi.slice(0, i); }
  return dijelovi.join("/");
};

/**
 * Napiši docs/uzori/<zaslon>/uzor.json za jednu ili više stranica prototipa.
 * @param {{ repo: string, commit: string, gradnja?: object }} odakle
 * @param {string[]} stranice pune putanje u izvornom repou
 */
export async function pocetniOpis(korijen, zaslon, odakle, stranice, izvor, { u, samostalno = false }) {
  if (!/^[\w-]+$/.test(zaslon)) throw new Error(`ime zaslona „${zaslon}” nije ispravno`);
  const putanja = join(korijen, MAPA, zaslon, "uzor.json");
  if (existsSync(putanja)) throw new Error(`${MAPA}/${zaslon}/uzor.json već postoji; za odluke koje čekaju pokreni --dopuni ${zaslon}`);
  const sve = [...new Set((await Promise.all([...new Set(stranice.map((p) => p.split("/")[0]))].map((m) => izvor.popis(m)))).flat())];
  const ima = new Set(sve), tekstovi = new Map();
  // Obilazak je sinkron; datoteka koja još nije dohvaćena prekida ga i dohvaća se.
  const obidi = async (koje) => {
    for (;;) {
      let treba;
      try {
        return obidiVeze(koje, { ima: (p) => ima.has(p), sve, tekst: (p) => { if (!tekstovi.has(p)) { treba = p; throw new Error("treba datoteku"); } return tekstovi.get(p); } });
      } catch (e) {
        if (!treba) throw e;
        tekstovi.set(treba, (await izvor.citaj(treba)).toString("utf8"));
      }
    }
  };
  const { koristi, nema, okviri } = await obidi(stranice);
  const mapa = zajednickaMapa(koristi);
  const rel = (p) => p.slice(mapa.length + 1);
  const odabrane = koristi.map(rel), uMapi = sve.filter((p) => p.startsWith(`${mapa}/`)).map(rel);
  // Stranica u <iframe> je zaseban dokument: njezin stil ne treba ogradu.
  const uOkviru = okviri.length > 0 ? (await obidi(okviri)).koristi.map(rel) : [];
  const izravne = new Set((await obidi(stranice)).veze.filter((v) => !uOkviru.includes(rel(v.iz))).map((v) => rel(v.u)));
  const zaseban = (p) => uOkviru.includes(p) && !izravne.has(p);

  const cilj = (iz) => (iz === "." ? u : `${u}/${iz}`);
  const pravila = sazmiPopis(odabrane, uMapi).map((iz) => ({ iz, u: cilj(iz) }));
  const dodaj = (iz, dopuna) => {
    const postojece = pravila.find((d) => d.iz === iz);
    if (postojece) Object.assign(postojece, dopuna); else pravila.push({ iz, u: cilj(iz), ...dopuna });
  };
  const css = odabrane.filter((p) => extname(p) === ".css");
  if (!samostalno) for (const d of [...pravila]) {
    const pokriva = css.filter((p) => d.iz === "." || p === d.iz || p.startsWith(`${d.iz}/`));
    if (pokriva.length > 0 && pokriva.every(zaseban)) d.css = false;
    else for (const p of pokriva.filter(zaseban)) dodaj(p, { css: false });
  }
  for (const p of odabrane.filter((x) => /\.(?:html|css|js)$/.test(x))) {
    if (!tekstovi.has(`${mapa}/${p}`)) continue;
    const dopuna = {};
    if (zaIzdvojiti(p, tekstovi.get(`${mapa}/${p}`))) dopuna.izdvoji = true;
    if (!samostalno && stranice.includes(`${mapa}/${p}`)) dopuna.samoTijelo = true;
    if (Object.keys(dopuna).length > 0) dodaj(p, dopuna);
  }

  // Stil uzora za <html> i <body> u ogradi vrijedi za korijen i tijelo, pa i skripte tamo moraju držati stanje.
  const ograda = { korijen: `.${zaslon}-uzor`, tijelo: `.${zaslon}-tijelo` };
  const izmjene = [];
  if (!samostalno) for (const p of odabrane.filter((x) => /\.m?js$|\.html$/.test(x) && !zaseban(x) && tekstovi.has(`${mapa}/${x}`))) {
    const tekst = tekstovi.get(`${mapa}/${p}`).replace(/\r\n/g, "\n");
    // Umetnuta skripta se izdvaja, pa se zamjena odnosi na izdvojenu datoteku.
    const dijelovi = p.endsWith(".html") ? izdvoji(p, tekst).nove.filter((n) => n.rel.endsWith(".js")).map((n) => ({ datoteka: n.rel, tekst: n.bajtovi.toString("utf8") })) : [{ datoteka: p, tekst }];
    for (const d of dijelovi) for (const [trazi, selektor, sto] of [["document.documentElement", ograda.korijen, "html"], ["document.body", ograda.tijelo, "body"]]) {
      const broj = d.tekst.split(trazi).length - 1;
      if (broj > 0) izmjene.push({ datoteka: d.datoteka, trazi, zamijeni: `document.querySelector('${selektor}')`, broj, razlog: `ograda stila: <${sto}> uzora je element ${selektor}` });
    }
  }

  const ogradeni = odabrane.filter((p) => TEKST.test(p) && !zaseban(p) && /\.(?:css|html)$/.test(p)).map((p) => tekstovi.get(`${mapa}/${p}`) ?? "");
  // Popis zbrojeva uz prototip, u mapi zaslona ili iznad nje.
  const iznad = mapa.split("/").map((_, i, d) => `${d.slice(0, i + 1).join("/")}/SHA256SUMS.txt`).reverse();
  const zbrojevi = odakle.gradnja ? undefined : iznad.find((p) => ima.has(p));
  const opis = {
    izvor: { repo: odakle.repo, commit: odakle.commit, mapa, ...(zbrojevi ? { zbrojevi } : {}), ...(odakle.gradnja ? { gradnja: odakle.gradnja } : {}) },
    stranice: stranice.map(rel),
    datoteke: pravila,
    ...(nema.length > 0 ? { izostavljeno: nema.map((n) => ({ putanja: posix.relative(mapa, n.putanja), razlog: "" })) } : {}),
    css: samostalno ? false : {
      ...ograda, dokument: [], kljuc: zaslon.toLowerCase().replace(/[^a-z0-9-]/g, "-"),
      ...(ogradeni.some((t) => /@font-face/.test(t)) ? { fontovi: null } : {}),
      // Putanje iz url() provjerava kopija sama (provjeriVeze), pa ovo nije odluka.
      ...(ogradeni.some((t) => /url\(\s*(?!["']?#)/.test(t)) ? { url: "zadrzi" } : {}),
      upozorenja: {},
    },
    izmjene,
    objasnjeno: [],
  };
  mkdirSync(dirname(putanja), { recursive: true });
  writeFileSync(putanja, `${JSON.stringify(opis, null, 2)}\n`);
  return { putanja, nekoristene: uMapi.filter((p) => !odabrane.includes(p)), nemaUIzvoru: nema };
}

/** U opis upiši prazna mjesta za sve što čeka odluku. Postojeće odluke i razlozi ostaju kako jesu. */
export function dopuni(korijen, zaslon) {
  const { putanja } = procitajOpis(korijen, zaslon);
  const s = slozi(korijen, zaslon);
  const opis = JSON.parse(readFileSync(putanja, "utf8"));
  if (opis.css) for (const w of s.otvoreno.upozorenja) (opis.css.upozorenja ??= {})[w] ??= "";
  for (const p of s.otvoreno.nema) if (!(opis.izostavljeno ??= []).some((x) => x.putanja === p)) opis.izostavljeno.push({ putanja: p, razlog: "" });
  opis.objasnjeno ??= [];
  for (const n of s.neobjasnjeno) {
    const postoji = opis.objasnjeno.find((o) => o.datoteka === n.datoteka && o.izraz === n.izraz);
    if (!postoji) opis.objasnjeno.push({ datoteka: n.datoteka, izraz: n.izraz, broj: n.broj, nalaz: n.zasto, razlog: "" });
    else if (!postoji.razlog) postoji.broj = n.broj;
  }
  // Prazno mjesto koje više ništa ne pogađa samo smeta; objašnjenje s razlogom ostaje i javlja se kao zastarjelo.
  opis.objasnjeno = opis.objasnjeno.filter((o) => o.razlog || !s.zastarjelo.some((z) => z.datoteka === o.datoteka && z.izraz === o.izraz));
  writeFileSync(putanja, `${JSON.stringify(opis, null, 2)}\n`);
  const prazno = (popis) => (popis ?? []).filter((x) => !x.razlog).length;
  return {
    greske: s.greske,
    prazno: { upozorenja: Object.values(opis.css?.upozorenja ?? {}).filter((x) => !x).length, izostavljeno: prazno(opis.izostavljeno), objasnjeno: prazno(opis.objasnjeno) },
  };
}

/** Početni opis, dohvat izvornika i popis odluka u jednom koraku. */
export async function pocni(korijen, zaslon, odakle, stranice, izvor, postavke) {
  const pocetno = await pocetniOpis(korijen, zaslon, odakle, stranice, izvor, postavke);
  await dohvati(korijen, zaslon, izvor);
  return { ...pocetno, ...dopuni(korijen, zaslon) };
}
