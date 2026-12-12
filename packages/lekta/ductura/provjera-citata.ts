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

export function profilProvjereCitata(profil: string): CitationSyncRules | null {
  return PRAVILA[profil] ?? null;
}

/** Nepodrzan profil vraca null (nista se ne nagada); podrzan daje nalaze samo iz teksta dokumenta. */
export function provjeriCitate(odlomci: ProvjeraCitataOdlomak[], profil = "fpzg", jezik = "hr"): ProvjeraCitataRezultat | null {
  const pravila = profilProvjereCitata(profil);
  if (!pravila) return null;
  const struktura = analyzeBibliographyStructure(odlomci, jezik);
  const imaLiteraturu = struktura.startParagraphIndex !== null;
  const sync = analyzeCitationBibliographySync(odlomci, struktura, pravila);
  const nalazi: ProvjeraCitataNalaz[] = [];

  // 1. Navod bez zapisa: samo kad literatura postoji (bez nje je to zasebna provjera "nema literature").
  if (imaLiteraturu) {
    // Uz `missing` i `author-year-mismatch`: zapis iste godine drugog autora ne smije sakriti nedostajuci zapis.
    for (const navod of sync.citations) {
      const status = sync.links.find((l) => l.citationId === navod.id)?.status;
      if (status === "missing" || status === "author-year-mismatch") {
        nalazi.push({ vrsta: "navod-bez-zapisa", odlomak: navod.paragraphIndex, tekst: navod.rawText, poruka: `Navod ${navod.rawText} nema zapis u popisu literature.` });
      }
    }
  }
  // 2. Zapis bez navoda.
  if (imaLiteraturu) {
    for (const id of struktura.uncitedEntryIds) {
      const zapis = struktura.entries.find((e) => e.id === id);
      if (!zapis) continue;
      nalazi.push({ vrsta: "zapis-bez-navoda", odlomak: zapis.paragraphIndices[0], tekst: zapis.rawText, poruka: "Zapis iz popisa literature nema navod u tekstu." });
    }
  }
  // 3. Doslovni citat bez stranice.
  // FPZG lokator moze biti i "(Horvat, 2021: 14)" (dvotocka bez oznake "str."); motor prepoznaje samo oznacene.
  const dvotocka = /(?:18|19|20)\d{2}[a-z]?\s*:\s*\d{1,4}/;
  for (const p of sync.pageIssues) {
    if (dvotocka.test(p.rawText)) continue;
    nalazi.push({ vrsta: "doslovni-citat-bez-stranice", odlomak: p.paragraphIndex, tekst: p.rawText, poruka: p.reason });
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
