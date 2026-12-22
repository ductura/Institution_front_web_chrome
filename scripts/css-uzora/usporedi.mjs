// node scripts/css-uzora/usporedi.mjs <opis.usporedba.json> [--sirine 1440,400] [--teme light] [--stanja "ime,ime"] [--sve]
// Otvara uzor i naš zaslon, prolazi ista stanja i ispisuje samo razlike. Izlaz 1 kad ih ima.
// Upute i primjer opisa: scripts/css-uzora/README.md
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { animacije, popisi, smiri, stilovi } from "./popis.mjs";
import { Zbirka, primijeniOdstupanja, usporediAnimacije, usporediStabla, uzrociStila } from "./stablo.mjs";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const POLJA = new Set(["uzor", "nas", "korijeni", "sirine", "teme", "stanja", "odstupanja", "omotaci", "nazivi", "kljuc"]);
const VISINA = { 400: 844 };

const adresa = (a, tema) => {
  const s = a.replaceAll("{tema}", tema);
  if (/^https?:|^file:/.test(s)) return s;
  const [putanja, upit] = s.split("?");
  return pathToFileURL(isAbsolute(putanja) ? putanja : join(REPO, putanja)).href + (upit ? `?${upit}` : "");
};

export function provjeriOpis(o) {
  const greske = Object.keys(o).filter((k) => !POLJA.has(k)).map((k) => `nepoznato polje „${k}”`);
  for (const k of ["uzor", "nas"]) if (!o[k]?.adresa) greske.push(`${k}.adresa nedostaje`);
  for (const x of [...(o.odstupanja ?? []), ...(o.omotaci ?? [])]) if (!x.razlog) greske.push(`nedostaje razlog: ${JSON.stringify(x)}`);
  for (const x of o.odstupanja ?? []) if (!x.svojstvo) greske.push(`odstupanje treba svojstvo: ${JSON.stringify(x)}`);
  return greske;
}

const KORACI = {
  klik: (s, sel) => s.locator(sel).first().click(),
  mis: (s, sel) => s.locator(sel).first().hover(),
  fokus: (s, sel) => s.locator(sel).first().focus(),
  upis: (s, sel, tekst) => s.locator(sel).first().fill(tekst),
  tipka: (s, ime) => s.keyboard.press(ime),
  cekaj: (s, sel) => s.locator(sel).first().waitFor(),
  makni: (s) => s.mouse.move(0, 0),
};

/** Otvara jednu stranu i dovodi je u traženo stanje. */
async function otvori(preglednik, strana, uvjeti, stanje, koraci) {
  const kontekst = await preglednik.newContext({ viewport: { width: uvjeti.sirina, height: VISINA[uvjeti.sirina] ?? 900 }, colorScheme: uvjeti.tema, reducedMotion: uvjeti.mirno ? "reduce" : "no-preference" });
  const s = await kontekst.newPage();
  const greske = [];
  s.on("pageerror", (e) => greske.push(e.message));
  if (strana.priprema) await (await import(pathToFileURL(join(REPO, strana.priprema)).href)).default(s, uvjeti);
  await s.goto(adresa(strana.adresa, uvjeti.tema));
  if (strana.cekaj) await s.locator(strana.cekaj).first().waitFor();
  await s.evaluate((t) => { document.documentElement.dataset.theme = t; }, uvjeti.tema);
  await s.evaluate(smiri);
  for (const [radnja, ...ulaz] of koraci) {
    if (!KORACI[radnja]) throw new Error(`nepoznat korak „${radnja}” u stanju „${stanje.ime}”`);
    await KORACI[radnja](s, ...ulaz);
    await s.evaluate(smiri);
  }
  return { s, greske, zatvori: () => kontekst.close() };
}

/**
 * @param {any} opis  sadržaj *.usporedba.json
 * @param {{ preglednik: import("@playwright/test").Browser, javi?: (redak: string) => void }} alat
 */
export async function usporedi(opis, { preglednik, javi = () => {} }) {
  const o = { korijeni: [["body", "body"]], sirine: [1440, 1250, 1050, 400], teme: ["dark", "light"], stanja: [{ ime: "početno" }], odstupanja: [], omotaci: [], nazivi: {}, ...opis };
  const zbirka = new Zbirka();
  const iskoristeno = new Set();
  let parova = 0;
  let kombinacija = 0;
  // Smanjeno kretanje mjeri se na prvoj širini: pravila za njega ne ovise o širini.
  const uvjeti = [...o.sirine.flatMap((sirina) => o.teme.map((tema) => ({ sirina, tema, mirno: false }))), ...o.teme.map((tema) => ({ sirina: o.sirine[0], tema, mirno: true }))];
  for (const u of uvjeti) for (const stanje of o.stanja) {
    if (stanje.sirine && !stanje.sirine.includes(u.sirina)) continue;
    kombinacija++;
    const gdje = `${u.sirina} ${u.tema}${u.mirno ? " smanjeno kretanje" : ""}, ${stanje.ime}`;
    const strane = [];
    try {
      // Jedna po jedna, da su u memoriji najviše dvije stranice.
      strane.push(await otvori(preglednik, o.uzor, u, stanje, stanje.koraci ?? []));
      strane.push(await otvori(preglednik, o.nas, u, stanje, stanje.koraciNas ?? stanje.koraci ?? []));
      const [A, B] = strane;
      const nadjene = B.greske.map((g) => ({ vrsta: "greška", uzor: null, nas: null, svojstvo: "greška na našoj stranici", prije: "(nema)", poslije: g }));
      for (const [i, [kodUzora, kodNas]] of o.korijeni.entries()) {
        const trazi = (strana, korijen) => strana.s.evaluate(popisi, {
          korijen, ostali: o.korijeni.filter((_, n) => n !== i).map((k) => k[strana === A ? 0 : 1]), omotaci: strana === A ? [] : o.omotaci.map((x) => x.selektor),
          odstupanja: o.odstupanja.map((x) => x.selektor ?? null), nazivi: strana === A ? {} : o.nazivi, kljuc: strana === A ? null : (o.kljuc ?? null),
        });
        const [a, b] = [await trazi(A, kodUzora), await trazi(B, kodNas)];
        if (!a && !b) continue;
        if (!a || !b) { nadjene.push({ vrsta: "element", uzor: null, nas: null, svojstvo: a ? "nema kod nas" : "nema u uzoru", prije: a ? kodUzora : "", poslije: b ? kodNas : "" }); continue; }
        const r = usporediStabla(a, b);
        parova += r.parova;
        nadjene.push(...r.razlike);
        const puni = [];
        for (let p = 0; p < r.stilovi.length; p += 200) {
          const dio = r.stilovi.slice(p, p + 200);
          const [x, y] = [await A.s.evaluate(stilovi, dio.map((d) => d.uzor.broj)), await B.s.evaluate(stilovi, dio.map((d) => d.nas.broj))];
          // Ostaju samo svojstva koja se razlikuju, da veliki zasloni ne pune memoriju.
          dio.forEach((d, n) => { const razl = [...new Set([...Object.keys(x[n]), ...Object.keys(y[n])])].filter((k) => x[n][k] !== y[n][k]); const uzmi = (z) => Object.fromEntries(razl.filter((k) => k in z).map((k) => [k, z[k]])); puni.push({ ...d, a: uzmi(x[n]), b: uzmi(y[n]) }); });
        }
        nadjene.push(...uzrociStila(puni));
      }
      nadjene.push(...usporediAnimacije(await A.s.evaluate(animacije), samoNase(await B.s.evaluate(animacije), o.kljuc), o.kljuc));
      const ostalo = primijeniOdstupanja(nadjene, o.odstupanja, iskoristeno);
      zbirka.dodaj(ostalo, gdje);
      javi(`${gdje}: ${ostalo.length === 0 ? "bez razlika" : `${ostalo.length} razlika`}`);
    } catch (e) {
      zbirka.dodaj([{ vrsta: "greška", uzor: null, nas: null, svojstvo: "stanje nije dosegnuto", prije: strane.length < 1 ? "uzor" : "naš zaslon", poslije: e.message.split("\n")[0] }], gdje);
      javi(`${gdje}: stanje nije dosegnuto`);
    } finally {
      for (const s of strane) await s.zatvori();
    }
  }
  const neiskoristeno = o.odstupanja.filter((_, i) => !iskoristeno.has(i));
  return { broj: zbirka.broj, redci: zbirka.redci(kombinacija), parova, neiskoristeno, kombinacija };
}

/** Aplikacija ima i svoje animacije; uspoređuju se samo one s prefiksom uzora. */
const samoNase = (sve, kljuc) => (kljuc ? Object.fromEntries(Object.entries(sve).filter(([ime]) => ime.startsWith(`${kljuc}-`))) : sve);

export async function pokreniPreglednik() {
  const { chromium } = createRequire(join(process.env.PLAYWRIGHT_REPO ?? REPO, "package.json"))("@playwright/test");
  return existsSync(chromium.executablePath()) ? chromium.launch() : chromium.launch({ channel: "chrome" });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [putanja, ...ostalo] = process.argv.slice(2);
  const zastavica = (ime) => { const i = ostalo.indexOf(`--${ime}`); return i < 0 ? null : ostalo[i + 1].split(",").map((x) => x.trim()); };
  if (!putanja || putanja.startsWith("--")) { console.error("Nedostaje putanja opisa (*.usporedba.json)."); process.exit(2); }
  const opis = JSON.parse(readFileSync(putanja, "utf8"));
  const greske = provjeriOpis(opis);
  if (greske.length > 0) { for (const g of greske) console.error(`usporedba: ${g}`); process.exit(2); }
  if (zastavica("sirine")) opis.sirine = zastavica("sirine").map(Number);
  if (zastavica("teme")) opis.teme = zastavica("teme");
  if (zastavica("stanja")) opis.stanja = opis.stanja.filter((s) => zastavica("stanja").includes(s.ime));
  const preglednik = await pokreniPreglednik();
  try {
    const r = await usporedi(opis, { preglednik, javi: (t) => console.error(t) });
    const granica = ostalo.includes("--sve") ? Infinity : 80;
    for (const redak of r.redci.slice(0, granica)) console.log(redak);
    if (r.broj > granica) console.log(`… i još ${r.broj - granica}; sve s --sve`);
    for (const x of r.neiskoristeno) console.log(`odstupanje se više ne pojavljuje: ${JSON.stringify(x)}`);
    console.log(`usporedba: ${r.broj} razlika, ${r.parova} uspoređenih parova, ${r.kombinacija} kombinacija`);
    process.exitCode = r.broj > 0 ? 1 : 0;
  } finally { await preglednik.close(); }
}
