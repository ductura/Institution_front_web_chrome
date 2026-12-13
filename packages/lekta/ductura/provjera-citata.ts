// Deterministicka provjera citata po profilu (LEKTA-PROVJERA-CITATA, prvo FPZG). Tanki sloj nad Lektinim
// motorom (`analyzeBibliographyStructure`, `analyzeCitationBibliographySync`), bez izmjene pinanih datoteka.
// Tri pravila: navod u tekstu bez zapisa u literaturi, zapis u literaturi bez navoda, doslovni citat bez
// broja stranice. Bez postotka, bez modela, bez mreze; isti rezultat za studenta i nastavnika. Ovo je
// provjera FORME navoda: ne ocjenjuje sadrzaj ni je li izvor stvaran ili ispravno prenesen.
import { analyzeBibliographyStructure } from "../src/analysis/bibliography-structure.ts";
import { analyzeCitationBibliographySync } from "../src/analysis/citation-bibliography-sync.ts";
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

export function profilProvjereCitata(profil: string): CitationSyncRules | null {
  return PRAVILA[profil] ?? null;
}

/** Nepodrzan profil vraca null (nista se ne nagada); podrzan daje nalaze samo iz teksta dokumenta. */
export function provjeriCitate(odlomci: ProvjeraCitataOdlomak[], profil = "fpzg", jezik = "hr"): ProvjeraCitataRezultat | null {
  const pravila = profilProvjereCitata(profil);
  if (!pravila) return null;
  // Motori rade nad uzastopnim indeksima 1..n (po redu ulaza); nalazi se na kraju vracaju na dobivene indekse.
  const izvorniIndeks = odlomci.map((o) => o.index);
  const bez = odlomci.map((o) => bezLokatora(o.text));
  const uMotor = odlomci.map((o, i) => ({ ...o, index: i + 1, text: bez[i].tekst }));
  const natrag = (i: number) => izvorniIndeks[i - 1] ?? i;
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
  nalazi.sort((a, b) => a.odlomak - b.odlomak || a.vrsta.localeCompare(b.vrsta));
  const broji = (v: ProvjeraCitataVrsta) => nalazi.filter((n) => n.vrsta === v).length;
  return {
    profil,
    nalazi,
    brojevi: { navodBezZapisa: broji("navod-bez-zapisa"), zapisBezNavoda: broji("zapis-bez-navoda"), doslovniCitatBezStranice: broji("doslovni-citat-bez-stranice") },
    imaLiteraturu,
  };
}
