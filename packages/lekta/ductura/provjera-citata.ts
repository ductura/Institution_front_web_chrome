// Deterministicka provjera citata po profilu (LEKTA-PROVJERA-CITATA, prvo FPZG). Tanki sloj nad Lektinim
// motorom (`analyzeBibliographyStructure`, `analyzeCitationBibliographySync`), bez izmjene pinanih datoteka.
// Tri pravila: navod u tekstu bez zapisa u literaturi, zapis u literaturi bez navoda, doslovni citat bez
// broja stranice. Bez postotka, bez modela, bez mreze; isti rezultat za studenta i nastavnika. Ovo je
// provjera FORME navoda: ne ocjenjuje sadrzaj ni je li izvor stvaran ili ispravno prenesen.
import { analyzeBibliographyStructure } from "../src/analysis/bibliography-structure.ts";
import { analyzeCitationBibliographySync } from "../src/analysis/citation-bibliography-sync.ts";
import { croatianSurnameStems } from "../src/citations/author-year.ts";
import { normalize } from "../src/utils/helpers.ts";
import type { CitationSyncRules } from "../src/profiles/profile-schema.ts";

export type ProvjeraCitataVrsta = "navod-bez-zapisa" | "zapis-bez-navoda" | "doslovni-citat-bez-stranice";

export interface ProvjeraCitataNalaz {
  vrsta: ProvjeraCitataVrsta;
  /** Indeks odlomka u dokumentu (isti kao `index` ulaznog odlomka). */
  odlomak: number;
  /** Tekst navoda ili zapisa, za prikaz uz nalaz. */
  tekst: string;
  /** Kratko objasnjenje na hrvatskom, bez ocjene sadrzaja. */
  poruka: string;
}

export interface ProvjeraCitataRezultat {
  profil: string;
  nalazi: ProvjeraCitataNalaz[];
  /** Samo brojevi nalaza po pravilu; nikad postotak ni ocjena. */
  brojevi: { navodBezZapisa: number; zapisBezNavoda: number; doslovniCitatBezStranice: number };
  /** Ima li dokument odjeljak literature; bez njega se pravila 1 i 2 ne mogu provjeriti. */
  imaLiteraturu: boolean;
}

export interface ProvjeraCitataOdlomak { index: number; text: string; headingLevel?: number | null; cell?: unknown }

/** Pravila po profilu. Prvo FPZG (autor-godina, stranica obvezna uz doslovni citat). */
const PRAVILA: Record<string, CitationSyncRules> = {
  fpzg: { mode: "author-year", requirePageForDirectQuotes: true, pageLabel: "str." },
};

// Narativni navod s lokatorom izvan godine: "Horvat (2021, str. 14)", "Horvat (2021: 14)". Motor prepoznaje samo
// "Horvat (2021)", pa se lokator uklanja iz kopije teksta koja ide motoru (izvorni tekst se ne mijenja).
const NARATIVNI_LOKATOR = /(\(\s*(?:18|19|20)\d{2}[a-z]?)\s*(?:,\s*(?:str|p|pp|s)\.?\s*|:\s*)\d{1,4}(?:\s*[-\u2013]\s*\d{1,4})?\s*\)/g;

/** Uklanja lokator iz kopije za motor i pamti polozaje (u tekstu bez lokatora) zatvorenih zagrada navoda koji ga je imao. */
function bezLokatora(izvor: string): { tekst: string; zatvorene: number[] } {
  const zatvorene: number[] = [];
  let tekst = "";
  let kraj = 0;
  for (const m of izvor.matchAll(NARATIVNI_LOKATOR)) {
    tekst += izvor.slice(kraj, m.index) + m[1] + ")";
    zatvorene.push(tekst.length - 1);
    kraj = m.index! + m[0].length;
  }
  return { tekst: tekst + izvor.slice(kraj), zatvorene };
}

const GODINA = "(?:18|19|20)\\d{2}[a-z]?";
// Lokator iza zadnje godine u grupi: ", str. 14", ", pp. 3-5", ": 14".
const LOKATOR_GRUPE = "(?:\\s*(?:,\\s*(?:str|p|pp|s)\\.?\\s*|:\\s*)\\d{1,4}(?:\\s*[-\u2013]\\s*\\d{1,4})?)";

/** Grupirane godine uz istog autora ("(Horvat, 2020, 2021)", "(Horvat, 2020; 2021)", "Horvat (2020, 2021)") postaju zasebni navodi; motor cita samo prvu godinu. */
function prosiriGrupe(tekst: string): string {
  const popis = new RegExp(`^(.*?[^\\d\\s,])\\s*,?\\s*(${GODINA}(?:\\s*,\\s*${GODINA})+)(${LOKATOR_GRUPE})?\\s*$`, "su");
  const samoGodina = new RegExp(`^\\s*${GODINA}(?:${LOKATOR_GRUPE})?\\s*$`, "u");
  const uZagradi = tekst.replace(/\(([^()]*)\)/g, (cijela, unutra: string) => {
    let autor = "";
    let promijenjeno = false;
    const dijelovi = unutra.split(";").map((dio) => {
      const g = popis.exec(dio.trim());
      if (g) {
        autor = g[1].trim();
        promijenjeno = true;
        // Lokator se cuva uz zadnju godinu grupe.
        const godine = g[2].split(",").map((y) => y.trim());
        return godine.map((y, k) => `${autor}, ${y}${k === godine.length - 1 ? (g[3] ?? "") : ""}`).join("; ");
      }
      const prefiks = /^(.*?[^\d\s,])\s*,?\s*(?:18|19|20)\d{2}/su.exec(dio.trim());
      if (prefiks) autor = prefiks[1].trim();
      if (autor && samoGodina.test(dio)) { promijenjeno = true; return `${autor}, ${dio.trim()}`; }
      return dio;
    });
    return promijenjeno ? `(${dijelovi.join("; ")})` : cijela;
  });
  const IME = "\\p{Lu}[\\p{L}'\u2019-]{2,}";
  return uZagradi.replace(new RegExp(`(${IME}(?:\\s+(?:i|and|&)\\s+${IME})?)\\s*\\(\\s*(${GODINA}(?:\\s*,\\s*${GODINA})+)(${LOKATOR_GRUPE})?\\s*\\)`, "gu"), (_c, ime: string, godine: string, lokator?: string) => {
    const popis = godine.split(",").map((y) => y.trim());
    return popis.map((y, k) => `${ime} (${y}${k === popis.length - 1 ? (lokator ?? "") : ""})`).join(", ");
  });
}

/** Narativni navod sa sklonjenim prezimenom ("Prema Horvatu (2021)") svodi se na prezime iz literature samo uz TOCNO jedno podudaranje. */
function uskladiPadeze(tekst: string, poznati: Set<string>): string {
  if (poznati.size === 0) return tekst;
  const narativni = new RegExp(`(?<![\\p{L}\\p{N}])(\\p{Lu}[\\p{L}'\u2019-]{2,}(?:\\s+(?:i|and|&)\\s+\\p{Lu}[\\p{L}'\u2019-]{2,})?)(\\s*\\(${GODINA}(?:\\s*(?:,\\s*(?:str|p|pp|s)\\.?\\s*|:\\s*)\\d{1,4}(?:\\s*[-\u2013]\\s*\\d{1,4})?)?\\s*\\))`, "gu");
  return tekst.replace(narativni, (_c, autori: string, rep: string) =>
    autori.replace(/\p{Lu}[\p{L}'\u2019-]{2,}/gu, (rijec) => {
      if (poznati.has(normalize(rijec).trim())) return rijec;
      const pogodci = [...new Set(croatianSurnameStems(rijec).filter((k) => poznati.has(normalize(k).trim())))];
      if (pogodci.length !== 1) return rijec;
      const nom = pogodci[0];
      return nom.charAt(0).toUpperCase() + nom.slice(1);
    }) + rep);
}

// Doslovni citat iza narativnog navoda: 'Horvat (2021) tvrdi: „...“' ili uklopljen: 'Horvat (2021) pise „...“'
// (motor trazi navodnike samo ispred navoda); dvotocka ili zarez nisu obvezni.
const CITAT_IZA = /^[^.„"“”()]{0,80}?[:,]?\s*[„"“]([^„"“”]{8,}?)[“”"]/u;
const LOKATOR_IZA = /^\s*[.,;]?\s*\(\s*(?:(?:str|p|pp|s)\.?\s*)?\d{1,4}(?:\s*[-\u2013]\s*\d{1,4})?\s*\)/iu;

// Puni zavrsni navod istog izvora s lokatorom: "(Horvat, 2021, str. 14)", "(Horvat, 2021: 14)", "(Horvat 2021, pp. 3-5)".
const PUNI_NAVOD_IZA = /^\s*[.,;]?\s*\(\s*([^()]*?)\s*(?:,\s*(?:str|p|pp|s)\.?\s*|:\s*)\d{1,4}(?:\s*[-\u2013]\s*\d{1,4})?\s*\)/iu;

/** Ima li tekst iza citata lokator: samostalni broj stranice ili puni navod koji sadrzi godinu navoda (isti izvor). */
function imaLokatorIza(iza: string, godina: string | null, autor: string): boolean {
  if (LOKATOR_IZA.test(iza)) return true;
  const puni = PUNI_NAVOD_IZA.exec(iza);
  if (!puni) return false;
  const g = /(?:18|19|20)\d{2}[a-z]?/u.exec(puni[1]);
  if (!g || (godina !== null && g[0] !== godina)) return false;
  // Isti izvor: svako prezime iz narativnog navoda mora biti i u zavrsnom navodu (isti autor, ne samo ista godina).
  // Zavrsni navod bez autora ("(2021, str. 14)") pripada navodu uz koji stoji.
  const zavrsniAutor = normalize(puni[1].slice(0, g.index)).trim();
  if (zavrsniAutor.replace(/[^\p{L}]/gu, "") === "") return true;
  // Cijela prezimena, ne podniz: "Horvat" ne smije proci uz "Horvatić".
  const rijeci = new Set(zavrsniAutor.split(/[^\p{L}\p{N}'\u2019-]+/u).filter(Boolean));
  const prezimena = autor.match(/\p{Lu}[\p{L}'\u2019-]{2,}/gu) ?? [];
  return prezimena.every((r) => rijeci.has(normalize(r).trim()));
}

export function profilProvjereCitata(profil: string): CitationSyncRules | null {
  return PRAVILA[profil] ?? null;
}

/** Nepodrzan profil vraca null (nista se ne nagada); podrzan daje nalaze samo iz teksta dokumenta. */
export function provjeriCitate(odlomci: ProvjeraCitataOdlomak[], profil = "fpzg", jezik = "hr"): ProvjeraCitataRezultat | null {
  const pravila = profilProvjereCitata(profil);
  if (!pravila) return null;
  // Motori rade nad uzastopnim indeksima 1..n (po redu ulaza); nalazi se na kraju vracaju na dobivene indekse.
  const izvorniIndeks = odlomci.map((o) => o.index);
  const natrag = (i: number) => izvorniIndeks[i - 1] ?? i;
  // Prvi prolaz (samo za popis autora iz literature); tekst navoda se tek zatim prilagodi.
  const prosireno = odlomci.map((o) => prosiriGrupe(o.text));
  const prvi = analyzeBibliographyStructure(odlomci.map((o, i) => ({ ...o, index: i + 1, text: prosireno[i] })), jezik);
  const poznati = new Set<string>();
  for (const zapis of prvi.entries) {
    const autor = zapis.authorYearKey?.split("|")[0];
    if (autor) poznati.add(autor.trim());
  }
  const odLiterature = prvi.startParagraphIndex ?? Number.POSITIVE_INFINITY;
  const prilagodjeno = prosireno.map((t, i) => (i + 1 >= odLiterature ? t : uskladiPadeze(t, poznati)));
  const bez = prilagodjeno.map((t) => bezLokatora(t));
  const uMotor = odlomci.map((o, i) => ({ ...o, index: i + 1, text: bez[i].tekst }));
  const struktura = analyzeBibliographyStructure(uMotor, jezik);
  const imaLiteraturu = struktura.startParagraphIndex !== null;
  const sync = analyzeCitationBibliographySync(uMotor, struktura, pravila);
  const nalazi: ProvjeraCitataNalaz[] = [];

  // 1. Navod bez zapisa: samo kad literatura postoji (bez nje je to zasebna provjera "nema literature").
  if (imaLiteraturu) {
    // Uz `missing` i `author-year-mismatch`: zapis iste godine drugog autora ne smije sakriti nedostajuci zapis.
    for (const navod of sync.citations) {
      const status = sync.links.find((l) => l.citationId === navod.id)?.status;
      if (status === "missing" || status === "author-year-mismatch") {
        nalazi.push({ vrsta: "navod-bez-zapisa", odlomak: natrag(navod.paragraphIndex), tekst: navod.rawText, poruka: `Navod ${navod.rawText} nema zapis u popisu literature.` });
      }
    }
  }
  // 2. Zapis bez navoda.
  if (imaLiteraturu) {
    // Citirani zapisi izvode se iz istih veza kao i navodi (`sync.links`), ne iz `struktura.uncitedEntryIds`
    // (drugi postupak koji gubi sufiks a/b). Visesmislene veze (ambiguous, duplicate-candidate) pokrivaju sve
    // kandidate: konzervativno, zapis koji bi mogao biti citiran se ne prijavljuje. author-year-mismatch ne pokriva.
    const citirani = new Set<string>();
    for (const veza of sync.links) {
      if (veza.status === "matched" || veza.status === "ambiguous" || veza.status === "duplicate-candidate") {
        for (const id of veza.candidates) citirani.add(id);
        if (veza.bibliographyEntryId) citirani.add(veza.bibliographyEntryId);
      }
    }
    for (const zapis of struktura.entries) {
      // Zapis bez prepoznatog autora i godine motor ne uparuje (ostaje u zasebnoj provjeri potpunosti).
      if (!zapis.authorYearKey || citirani.has(zapis.id)) continue;
      nalazi.push({ vrsta: "zapis-bez-navoda", odlomak: natrag(zapis.paragraphIndices[0]), tekst: zapis.rawText, poruka: "Zapis iz popisa literature nema navod u tekstu." });
    }
  }
  // 3. Doslovni citat bez stranice.
  // FPZG lokator moze biti i "(Horvat, 2021: 14)" (dvotocka bez oznake "str."); motor prepoznaje samo oznacene.
  const dvotocka = /(?:18|19|20)\d{2}[a-z]?\s*:\s*\d{1,4}/;
  for (const p of sync.pageIssues) {
    if (dvotocka.test(p.rawText)) continue;
    // Narativni citat s lokatorom izvan godine ima stranicu (lokator je uklonjen samo u kopiji za motor).
    // Lokator se veze uz konkretno pojavljivanje (polozaj navoda), ne uz isti tekst drugdje u odlomku.
    const navod = sync.citations.find((c) => c.id === p.citationId);
    if (navod && bez[p.paragraphIndex - 1]?.zatvorene.some((q) => q >= navod.start && q < navod.start + navod.rawText.length)) continue;
    nalazi.push({ vrsta: "doslovni-citat-bez-stranice", odlomak: natrag(p.paragraphIndex), tekst: p.rawText, poruka: p.reason });
  }
  // Doslovni citat iza narativnog navoda bez lokatora (motor ga ne prepoznaje kao citat).
  const vecJavljeno = new Set(sync.pageIssues.map((p) => p.citationId));
  for (const navod of sync.citations) {
    if (navod.form !== "narrative" || navod.locator || vecJavljeno.has(navod.id)) continue;
    if (bez[navod.paragraphIndex - 1]?.zatvorene.some((q) => q >= navod.start && q < navod.end)) continue;
    const tekst = bez[navod.paragraphIndex - 1]?.tekst ?? "";
    const iza = tekst.slice(navod.end);
    const citat = CITAT_IZA.exec(iza);
    if (!citat || citat[1].trim().split(/\s+/).length < 3) continue;
    // Zavrsni navod bez lokatora motor vec javlja kao nalaz; isti citat se ne javlja drugi put.
    const krajCitata = navod.end + citat[0].length;
    const vecPrijavljen = sync.pageIssues.some((p) => {
      const c = sync.citations.find((x) => x.id === p.citationId);
      return c !== undefined && c.paragraphIndex === navod.paragraphIndex && c.start >= navod.end && c.start <= krajCitata + 3;
    });
    if (vecPrijavljen) continue;
    const godinaNavoda = /(?:18|19|20)\d{2}[a-z]?/u.exec(navod.rawText)?.[0] ?? null;
    const autorNavoda = navod.rawText.split("(")[0];
    if (imaLokatorIza(iza.slice(citat[0].length), godinaNavoda, autorNavoda)) continue;
    nalazi.push({ vrsta: "doslovni-citat-bez-stranice", odlomak: natrag(navod.paragraphIndex), tekst: navod.rawText, poruka: "Doslovni citat uz navod nema broj stranice." });
  }
  nalazi.sort((a, b) => a.odlomak - b.odlomak || a.vrsta.localeCompare(b.vrsta));
  const broji = (v: ProvjeraCitataVrsta) => nalazi.filter((n) => n.vrsta === v).length;
  return {
    profil,
    nalazi,
    brojevi: { navodBezZapisa: broji("navod-bez-zapisa"), zapisBezNavoda: broji("zapis-bez-navoda"), doslovniCitatBezStranice: broji("doslovni-citat-bez-stranice") },
    imaLiteraturu,
  };
}
