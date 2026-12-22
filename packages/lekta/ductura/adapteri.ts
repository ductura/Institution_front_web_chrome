/**
 * Ductura adapteri za @ductura/lekta: povezuju Lektine mrezne tocke s Ductura API slojem.
 *
 * Lekta iz preglednika zove Crossref izravno (provjera postojanja reference i obogacivanje
 * literature). U Ducturi isti zahtjev ide kroz Ductura API (SRV-CITAT-PROVJERA, poslužiteljski
 * proxy): adapter iz Lektine Crossref adrese slozi upit za rutu, a odgovor rute (status i Crossref
 * tijelo) vrati u obliku koji Lektin kod cita. Lektin kod ostaje isti, pa je i ishod isti.
 *
 * Od Lekte v2.2.18 (L2, DAN-1628) adapteri idu kroz Lektine javne ulaze, bez zakrpe nad njezinim izvorom:
 * `setNetworkTransport` (config/network.ts) za mrezu i `setHrCheckerFactory` (audits/spellcheck-runner.ts)
 * za pravopis. Lekta bez postavljenog prijenosa zove preglednikov zadani mrezni poziv (Ductura to
 * zamjenom config/network.ts zatvara i u paketu), a bez tvornice ucitava vlastiti
 * Hunspell i rjecnik; zato ovaj modul vec pri uvozu sve zatvara (mreza 'disabled', pravopis nedostupan),
 * a `ukloniDucturaAdaptere` vraca isto zatvoreno stanje, nikad Lektino zadano.
 *
 * Analitika alata je uvijek iskljucena (nema rute za pracenje korisnika); domaci korpus nema rutu
 * pa je i on iskljucen. Pravopis daje tvornica nad hr-dictom (dict/pogon.ts).
 */
import { setNetworkTransport, type NetworkTransport, type NetworkTransportKind } from "../src/config/network.ts";
import { setHrCheckerFactory, type HrCheckerFactory } from "../src/audits/spellcheck-runner.ts";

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

/**
 * Odgovor u obliku koji Lektini pozivatelji citaju: samo `ok`, `status` i `json()` (vidi config/network.ts,
 * "pozivatelj cita samo ono sto mu treba"). Nije pravi `Response`, jer bi on odbio status izvan 200-599 i
 * tijelo uz 204; zato se oblik pretvara u Lektin tip `Response` samo ovdje.
 */
function odgovor(status: number, tijelo: unknown): Response {
  const oblik = { ok: status >= 200 && status < 300, status, json: async () => tijelo };
  return oblik as unknown as Response;
}

/** Prijenos za jednu Lektinu Crossref tocku kroz jednu Ductura operaciju. */
export function crossrefKrozDucturu(poziv: DucturaPoziv, operacija: string): NetworkTransport {
  return async (url, init) => {
    const upit = upitIzCrossrefAdrese(url);
    // Adresa koju adapter ne prenosi: odgovor bez tijela, Lekta ga cita kao neprovjereno.
    if (!upit) return odgovor(400, null);
    const signal = init?.signal ?? null;
    if (signal?.aborted) throw signal.reason ?? new DOMException("Prekinuto.", "AbortError");
    const { status, tijelo } = await poziv(operacija, upit, { signal });
    return odgovor(status, tijelo);
  };
}

/** Sve Lektine mrezne tocke (config/network.ts). */
const MREZNE_TOCKE: readonly NetworkTransportKind[] = ["crossref-existence", "crossref-enrichment", "domestic-corpus", "tool-analytics"];

/** Tvornica bez pogona: pravopisna provjera javlja da nije dostupna (tekst nikamo ne ide). */
const PRAVOPIS_NEDOSTUPAN: HrCheckerFactory = async () => {
  throw new Error("Pravopisna provjera nije dostupna.");
};

/** Postavi Ductura adaptere: Crossref kroz Ductura API; domaci korpus i analitika ostaju iskljuceni. */
export function postaviDucturaAdaptere(opcije: { poziv: DucturaPoziv; pravopis?: HrCheckerFactory | null }): void {
  setNetworkTransport("crossref-existence", crossrefKrozDucturu(opcije.poziv, CITATI_OPERACIJE.provjeraPostojanja));
  setNetworkTransport("crossref-enrichment", crossrefKrozDucturu(opcije.poziv, CITATI_OPERACIJE.obogacivanje));
  setNetworkTransport("domestic-corpus", "disabled");
  setNetworkTransport("tool-analytics", "disabled");
  setHrCheckerFactory(opcije.pravopis ?? PRAVOPIS_NEDOSTUPAN);
}

/** Ukloni sve adaptere (odjava, testovi): mreza iskljucena i pravopis nedostupan, nikad Lektino zadano. */
export function ukloniDucturaAdaptere(): void {
  for (const vrsta of MREZNE_TOCKE) setNetworkTransport(vrsta, "disabled");
  setHrCheckerFactory(PRAVOPIS_NEDOSTUPAN);
}

// Zatvoreno od prvog uvoza, i neovisno o zamjeni config/network.ts (Lekta bez postavljenog prijenosa ide na mrezu).
ukloniDucturaAdaptere();
