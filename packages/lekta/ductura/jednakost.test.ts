// Dokaz jednakosti s Lektom i mjerenje brzine (WEB-LEKTA-PAKET, c.7628013973 t. 4).
//
// Ulaz: izmisljeni .docx radovi (sinteticki tekst, nijedan stvarni rad) u tri velicine i dva profila.
// Izlaz analize paketa usporeduje se s izlazom Lektina koda s pina:
//  - uvijek sa snimkom Lektina izlaza (ductura/jednakost/lekta-izlaz.json: SHA-256 kanonskog JSON-a po ulazu);
//  - kad je postavljen LEKTA_IZVOR (doslovni pin, vidi README), i uzivo s Lektinim kodom iz te mape,
//    a uz LEKTA_JEDNAKOST_SNIMI=1 snimak i mjerenje se ponovno zapisuju iz Lekte.
// Brzina: medijan vremena analize po 1000 rijeci, paket i (uz LEKTA_IZVOR) Lekta naizmjence.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { analyzeFixture, resolveProfile } from "../src/analysis/golden-entry.ts";
import { findVerifiedProfile } from "../src/profiles/profile-registry.ts";
import { composeAnalysisProfile } from "../src/profiles/compose-profile.ts";
import { writeZip } from "../src/repair/zip-codec.ts";

type Analiza = typeof analyzeFixture;
const PKG = join(import.meta.dirname, "..");
const SNIMAK = join(import.meta.dirname, "jednakost", "lekta-izlaz.json");
const MJERENJE = join(import.meta.dirname, "jednakost", "mjerenje.json");
const IZVOR = process.env.LEKTA_IZVOR ? (isAbsolute(process.env.LEKTA_IZVOR) ? process.env.LEKTA_IZVOR : resolve(PKG, process.env.LEKTA_IZVOR)) : null;
const SNIMI = process.env.LEKTA_JEDNAKOST_SNIMI === "1";

const enc = new TextEncoder();
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const STILOVI = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${W}>` +
  '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>' +
  '<w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:rPrDefault></w:docDefaults>' +
  '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/>' +
  '<w:pPr><w:spacing w:after="0" w:line="360" w:lineRule="auto"/><w:jc w:val="both"/></w:pPr></w:style>' +
  '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/>' +
  '<w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style>' +
  '<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/>' +
  '<w:pPr><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/></w:rPr></w:style></w:styles>';
const DIJELOVI = {
  "[Content_Types].xml": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>',
  "_rels/.rels": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
  "word/_rels/document.xml.rels": '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
  "word/styles.xml": STILOVI,
};

const RIJECI = ("analiza politika drustvo institucija pristup okvir istrazivanje podaci rezultat zakljucak teorija " +
  "model uloga proces razvoj sustav odnos promjena utjecaj pitanje izvor metoda primjer razina struktura vrijednost " +
  "javnost medij zajednica suradnja odluka pravilo norma praksa kontekst usporedba").split(" ");
const AUTORI = ["Horvat", "Kovac", "Babic", "Maric", "Juric", "Novak", "Knezevic", "Vukovic"];

/** Deterministicki generator (mulberry32), da je isti ulaz uvijek isti. */
function prng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const odlomak = (tekst: string, stil?: string) =>
  `<w:p>${stil ? `<w:pPr><w:pStyle w:val="${stil}"/></w:pPr>` : ""}<w:r><w:t xml:space="preserve">${tekst}</w:t></w:r></w:p>`;

/** Izmisljeni rad od otprilike `rijeci` rijeci: naslovi, odlomci s citatima autor-godina i popis literature. */
function rad(rijeci: number, seed: number): { bytes: Promise<Uint8Array>; rijeci: number } {
  const r = prng(seed);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]!;
  const tijelo: string[] = [odlomak("IZMISLJENI SEMINARSKI RAD"), odlomak("Uvod", "Heading1")];
  let n = 0, poglavlje = 1;
  while (n < rijeci) {
    if (n > 0 && n % 600 < 60) tijelo.push(odlomak(`${++poglavlje}. Poglavlje ${pick(RIJECI)}`, "Heading1"));
    if (n % 300 < 60 && n > 0) tijelo.push(odlomak(`Odjeljak ${pick(RIJECI)} i ${pick(RIJECI)}`, "Heading2"));
    const recenice: string[] = [];
    for (let s = 0; s < 4; s++) {
      const duljina = 8 + Math.floor(r() * 10);
      const rr = Array.from({ length: duljina }, () => pick(RIJECI));
      rr[0] = rr[0]!.charAt(0).toUpperCase() + rr[0]!.slice(1);
      const citat = r() < 0.4 ? ` (${pick(AUTORI)}, ${2000 + Math.floor(r() * 24)})` : "";
      recenice.push(`${rr.join(" ")}${citat}.`);
      n += duljina;
    }
    tijelo.push(odlomak(recenice.join(" ")));
  }
  tijelo.push(odlomak("Literatura", "Heading1"));
  for (const a of AUTORI) tijelo.push(odlomak(`${a}, I. (20${10 + a.length}). ${pick(RIJECI)} i ${pick(RIJECI)}. Izmisljeni casopis, ${a.length}(2), 1-20.`));
  const sect = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>';
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${tijelo.join("")}${sect}</w:body></w:document>`;
  const entries = Object.entries({ ...DIJELOVI, "word/document.xml": doc }).map(([name, xml]) => ({ name, data: enc.encode(xml) }));
  return { bytes: writeZip(entries), rijeci: n };
}

const ULAZI = [
  { ime: "kratki", rijeci: 500, seed: 11, profil: "fpzg-politologija-zavrsni" },
  { ime: "srednji", rijeci: 2000, seed: 22, profil: "fpzg-novinarstvo-zavrsni-tekst" },
  { ime: "dugi", rijeci: 6000, seed: 33, profil: "fpzg-politologija-zavrsni" },
];

/** Snimak izlaza: SHA-256 i duljina kanonskog JSON-a (isti kod daje isti redoslijed kljuceva). */
function otisak(v: unknown): { sha256: string; znakova: number } {
  const t = JSON.stringify(v);
  return { sha256: createHash("sha256").update(t).digest("hex"), znakova: t.length };
}

/** Izlaz bez polja koja ovise o satu (vrijeme analize); sve ostalo ostaje. */
function bezVremena(v: unknown): unknown {
  return JSON.parse(JSON.stringify(v, (k, x) => (/^(?:analyzedAt|generatedAt|timestamp|durationMs|elapsedMs|startedAt|finishedAt)$/.test(k) ? undefined : x)));
}

async function analiziraj(analiza: Analiza, u: (typeof ULAZI)[number]) {
  const { bytes } = rad(u.rijeci, u.seed);
  const file = new File([(await bytes) as Uint8Array<ArrayBuffer>], `${u.ime}.docx`);
  return bezVremena(await analiza(file, { profileId: u.profil }));
}

async function lektinaAnaliza(): Promise<Analiza | null> {
  if (!IZVOR) return null;
  const ulaz = join(IZVOR, "src", "analysis", "golden-entry.ts");
  if (!existsSync(ulaz)) throw new Error(`LEKTA_IZVOR nema ${ulaz}`);
  return ((await import(/* @vite-ignore */ ulaz)) as { analyzeFixture: Analiza }).analyzeFixture;
}

async function medijanMs(fn: () => Promise<unknown>, puta: number): Promise<number[]> {
  const t: number[] = [];
  for (let i = 0; i < puta; i++) {
    const s = performance.now();
    await fn();
    t.push(performance.now() - s);
  }
  return t;
}
const medijan = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]!;

describe("paket daje isti izlaz kao Lekta na izmisljenim radovima", () => {
  it("isti izlaz analize za svaki ulaz (snimak Lekte, a uz LEKTA_IZVOR i uzivo)", async () => {
    const lekta = await lektinaAnaliza();
    const paket: Record<string, unknown> = {};
    for (const u of ULAZI) paket[u.ime] = await analiziraj(analyzeFixture, u);
    if (lekta) {
      const uzivo: Record<string, unknown> = {};
      for (const u of ULAZI) uzivo[u.ime] = await analiziraj(lekta, u);
      expect(paket).toEqual(uzivo);
      if (SNIMI) {
        const zapis = Object.fromEntries(Object.entries(uzivo).map(([k, v]) => [k, otisak(v)]));
        writeFileSync(SNIMAK, JSON.stringify(zapis, null, 2) + "\n");
      }
    }
    const snimak = JSON.parse(readFileSync(SNIMAK, "utf8")) as Record<string, { sha256: string; znakova: number }>;
    expect(Object.keys(snimak)).toEqual(ULAZI.map((u) => u.ime));
    expect(Object.fromEntries(Object.entries(paket).map(([k, v]) => [k, otisak(v)]))).toEqual(snimak);
    // Ulazi nisu prazni: analiza nalazi citate i naslove, pa jednakost nije jednakost praznog.
    for (const { znakova } of Object.values(snimak)) expect(znakova).toBeGreaterThan(5000);
  }, 120_000);

  it("nepoznatom profilu ne dodjeljuje pravila drugog fakulteta", async () => {
    const nepoznat = "nepostojeci-fakultet-zavrsni";
    expect(() => resolveProfile(nepoznat)).toThrow(nepoznat);
    const lekta = await lektinaAnaliza();
    if (lekta) await expect(analiziraj(lekta, { ...ULAZI[0]!, profil: nepoznat })).rejects.toThrow(nepoznat);
  });

  // Stariji pinovi imaju samo hrvatski katalog. Čim se pojave strani profili,
  // pripadajući katalog mora biti u paketu i svaka zemlja ulazi u usporedbu.
  it("pravila, nazivi i rezultat za isti rad po zemlji iz Lektina kataloga", async () => {
    const indeks = "data/profiles/verified-profiles-index.json";
    const katalog = "data/catalog/svijet-catalog.json";
    const procitaj = (dir: string, file: string) => JSON.parse(readFileSync(join(dir, file), "utf8"));
    const profili = procitaj(PKG, indeks) as { id: string; unitId: string }[];
    const imaKatalog = existsSync(join(PKG, katalog));
    const ustanove: { country: string; units: { id: string; family: string }[] }[] = imaKatalog ? procitaj(PKG, katalog) : [];
    const lekta = await lektinaAnaliza();
    if (IZVOR) {
      expect(profili).toEqual(procitaj(IZVOR, indeks));
      expect(imaKatalog).toBe(existsSync(join(IZVOR, katalog)));
      if (imaKatalog) expect(ustanove).toEqual(procitaj(IZVOR, katalog));
      const pravila = "data/profiles/verified-profiles-heavy.json";
      expect(procitaj(PKG, pravila)).toEqual(procitaj(IZVOR, pravila));
    }
    const uzorak = new Map([["HR", "fpzg-politologija-zavrsni"]]);
    const zemlje = new Map(ustanove.flatMap(({ country, units }) => units.map(u => [u.id, country] as const)));
    const sProfilom = new Set(profili.map(p => p.unitId));
    for (const { id, unitId } of profili) {
      // Strane jedinice nose prefiks zemlje. I nova zemlja mora imati katalog.
      const oznaka = unitId.match(/^([a-z]{2})-/)?.[1]?.toUpperCase();
      if (oznaka) expect(zemlje.get(unitId), unitId).toBe(oznaka);
      const zemlja = zemlje.get(unitId);
      if (zemlja && !uzorak.has(zemlja)) uzorak.set(zemlja, id);
    }
    const izvorni = IZVOR ? (await import(/* @vite-ignore */ join(IZVOR, "src/profiles/compose-profile.ts"))).composeAnalysisProfile : null;
    // Usporedi i zastavice bodovanja nakon primjene preporuka, za svaki strani profil.
    if (izvorni) {
      for (const { id, unitId } of profili) {
        if (!zemlje.has(unitId)) continue;
        const profil = findVerifiedProfile(id);
        expect(profil?.rules, id).toBeDefined();
        const definition = { id, rules: { ...profil!.rules } };
        const ulaz = { definition, unitId, workType: profil!.workTypes[0] ?? "final", citationStyle: "apa" };
        expect(composeAnalysisProfile(ulaz), id).toEqual(izvorni(ulaz));
      }
    }
    // Bez posebnih pravila ostaje osnovni profil obitelji studija.
    const provjereno = new Set<string>();
    for (const { country, units } of ustanove) {
      for (const { id, family } of units) {
        const kljuc = country + "/" + family;
        if (sProfilom.has(id) || provjereno.has(kljuc)) continue;
        provjereno.add(kljuc);
        const opci = { family, workType: "final", citationStyle: "apa" };
        const ulaz = { ...opci, unitId: id };
        const rezultat = composeAnalysisProfile(ulaz);
        expect(rezultat, id).toEqual(composeAnalysisProfile(opci));
        if (izvorni) expect(rezultat, id).toEqual(izvorni(ulaz));
      }
    }
    for (const [zemlja, profil] of uzorak) {
      const ulaz = { ...ULAZI[0]!, profil };
      expect(resolveProfile(profil).definitionId).toBe(profil);
      const rezultat = await analiziraj(analyzeFixture, ulaz);
      expect(otisak(rezultat).znakova).toBeGreaterThan(5000);
      if (lekta) expect(rezultat, zemlja).toEqual(await analiziraj(lekta, ulaz));
    }
  }, 120_000);

  it("izmisljeni rad je deterministican, a drugi ulaz daje drugi izlaz (negativna kontrola)", async () => {
    const a = await analiziraj(analyzeFixture, ULAZI[0]!);
    expect(await analiziraj(analyzeFixture, ULAZI[0]!)).toEqual(a);
    expect(await analiziraj(analyzeFixture, { ...ULAZI[0]!, seed: 12 })).not.toEqual(a);
  }, 60_000);

  it("brzina: vrijeme po 1000 rijeci, paket uz Lektu (uz LEKTA_IZVOR) i uz snimljeno mjerenje", async () => {
    const lekta = await lektinaAnaliza();
    const u = ULAZI[2]!;
    const { bytes, rijeci } = rad(u.rijeci, u.seed);
    const b = await bytes;
    const jednom = (analiza: Analiza) => () => analiza(new File([b as Uint8Array<ArrayBuffer>], "dugi.docx"), { profileId: u.profil });
    await jednom(analyzeFixture)(); // zagrijavanje
    if (lekta) await jednom(lekta)();
    const paketT: number[] = [], lektaT: number[] = [];
    for (let i = 0; i < 5; i++) {
      paketT.push(...(await medijanMs(jednom(analyzeFixture), 1)));
      if (lekta) lektaT.push(...(await medijanMs(jednom(lekta), 1)));
    }
    const po1000 = (t: number[]) => Math.round((medijan(t) / rijeci) * 1000 * 10) / 10;
    const paketMs = po1000(paketT);
    if (lekta) {
      const lektaMs = po1000(lektaT);
      const zapis = { rijeci, profil: u.profil, ponavljanja: 5, paketMsPo1000Rijeci: paketMs, lektaMsPo1000Rijeci: lektaMs,
        omjer: Math.round((paketMs / lektaMs) * 100) / 100, procesor: cpus()[0]?.model ?? "?", node: process.version };
      console.log("mjerenje", JSON.stringify(zapis));
      // Isti kod: razlika je samo sum mjerenja.
      expect(paketMs).toBeLessThan(lektaMs * 1.5 + 5);
      if (SNIMI) writeFileSync(MJERENJE, JSON.stringify(zapis, null, 2) + "\n");
    }
    const snimljeno = JSON.parse(readFileSync(MJERENJE, "utf8")) as { lektaMsPo1000Rijeci: number };
    console.log("paket ms po 1000 rijeci", paketMs, "Lekta (snimljeno)", snimljeno.lektaMsPo1000Rijeci);
    // Na drugom stroju (CI) samo granica protiv patoloskog usporenja, ne usporedba strojeva.
    expect(paketMs).toBeGreaterThan(0);
    expect(paketMs).toBeLessThan(snimljeno.lektaMsPo1000Rijeci * 20 + 200);
  }, 180_000);
});
