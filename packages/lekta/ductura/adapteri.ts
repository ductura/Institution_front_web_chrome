/**
 * Ductura adapteri za @ductura/lekta: povezuju Lektine mrezne tocke s Ductura API slojem.
 *
 * Lekta iz preglednika zove Crossref izravno (provjera postojanja reference i obogacivanje
 * literature). U Ducturi isti zahtjev ide kroz Ductura API (SRV-CITAT-PROVJERA, poslužiteljski
 * proxy): adapter iz Lektine Crossref adrese slozi upit za rutu, a odgovor rute (status i Crossref
 * tijelo) vrati u obliku koji Lektin kod cita. Lektin kod ostaje isti, pa je i ishod isti.
 *
 * Analitika alata je zadano iskljucena (nema rute za pracenje korisnika); domaci korpus nema rutu
 * pa ostaje bez prijenosa. Pravopisni pogon (Hunspell i hr-dict) postavlja se ovdje kad stigne
 * WEB-LEKTA-HRDICT.
 */
import {
  postaviPravopisniPogon,
  postaviPrijenos,
  type PravopisniPogon,
  type Prijenos,
  type PrijenosOdgovor,
} from "../src/integration/ductura-adapteri.ts";

/** Poziv Ductura API sloja: ime operacije i upit; vraca HTTP status i tijelo odgovora. */
export type DucturaPoziv = (
  operacija: string,
  upit: Readonly<Record<string, string>>,
  opcije: { readonly signal?: AbortSignal | null },
) => Promise<{ readonly status: number; readonly tijelo: unknown }>;

/** Operacije SRV-CITAT-PROVJERA (jos nisu u izvatku ugovora; vidi README, Pretpostavke). */
export const CITATI_OPERACIJE = {
  provjeraPostojanja: "citations.verify-existence.get",
  obogacivanje: "citations.enrich.get",
} as const;

const CROSSREF_ISHODISTE = "https://api.crossref.org";

/**
 * Upit za Ductura rutu iz adrese koju Lekta slaze za Crossref, ili null za svaku drugu adresu.
 * works/<doi> daje { doi }; works?... daje parametre upita doslovno (query.bibliographic, rows, mailto ...).
 */
export function upitIzCrossrefAdrese(adresa: string): Record<string, string> | null {
  let u: URL;
  try {
    u = new URL(adresa);
  } catch {
    return null;
  }
  if (u.origin !== CROSSREF_ISHODISTE || u.hash) return null;
  if (u.pathname === "/works") {
    const upit: Record<string, string> = {};
    for (const [kljuc, vrijednost] of u.searchParams) {
      if (Object.prototype.hasOwnProperty.call(upit, kljuc)) return null;
      upit[kljuc] = vrijednost;
    }
    return Object.keys(upit).length > 0 ? upit : null;
  }
  const doi = /^\/works\/(.+)$/.exec(u.pathname);
  if (!doi || u.search) return null;
  try {
    return { doi: decodeURIComponent(doi[1]!) };
  } catch {
    return null;
  }
}

/** Odgovor bez tijela za adresu koju adapter ne prenosi: Lekta ga cita kao neprovjereno. */
const ODBIJENO: PrijenosOdgovor = { ok: false, status: 400, json: async () => null };

/** Prijenos za jednu Lektinu Crossref tocku kroz jednu Ductura operaciju. */
export function crossrefKrozDucturu(poziv: DucturaPoziv, operacija: string): Prijenos {
  return async (url, init) => {
    const upit = upitIzCrossrefAdrese(url);
    if (!upit) return ODBIJENO;
    const signal = init?.signal ?? null;
    if (signal?.aborted) throw signal.reason ?? new DOMException("Prekinuto.", "AbortError");
    const { status, tijelo } = await poziv(operacija, upit, { signal });
    return { ok: status >= 200 && status < 300, status, json: async () => tijelo };
  };
}

/** Postavi Ductura adaptere: Crossref kroz Ductura API; analitika ostaje iskljucena. */
export function postaviDucturaAdaptere(opcije: { poziv: DucturaPoziv; pravopis?: PravopisniPogon | null }): void {
  postaviPrijenos("provjera-postojanja", crossrefKrozDucturu(opcije.poziv, CITATI_OPERACIJE.provjeraPostojanja));
  postaviPrijenos("obogacivanje-crossref", crossrefKrozDucturu(opcije.poziv, CITATI_OPERACIJE.obogacivanje));
  postaviPrijenos("analitika-alata", null);
  postaviPravopisniPogon(opcije.pravopis ?? null);
}

/** Ukloni sve adaptere (odjava, testovi). */
export function ukloniDucturaAdaptere(): void {
  for (const vrsta of ["provjera-postojanja", "obogacivanje-crossref", "domaci-korpus", "analitika-alata"] as const) {
    postaviPrijenos(vrsta, null);
  }
  postaviPravopisniPogon(null);
}
