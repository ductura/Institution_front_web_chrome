/**
 * Ductura: adapteri za ono sto Lekta u pregledniku radi izravno (mreza, analitika, pravopisni pogon).
 *
 * Ova datoteka NIJE iz Lekte: dodaje je PRILAGODBE.patch. Lektine datoteke koje bi same zvale mrezu
 * (Crossref, domaci korpus, analitika alata) ili ucitavale Hunspell i rjecnik ovdje traze prijenos.
 * Ductura ga postavlja pri pokretanju (packages/lekta/ductura/adapteri.ts) tako da svaki poziv ide
 * kroz Ductura API sloj. Dok prijenos nije postavljen, Lektin kod radi kao Lekta bez mreze: provjera
 * postojanja vraca 'unchecked', obogacivanje prazan popis, analitika nista ne salje (zadano iskljucena),
 * a pravopisna provjera javlja da nije dostupna.
 */

/** Odgovor u obliku koji Lektin kod cita (ok, status, json). */
export interface PrijenosOdgovor {
  ok: boolean;
  status: number;
  json: () => Promise<any>;
}

/** Prijenos u obliku Lektina `fetchImpl` (URL Lektina odredista i opcije zahtjeva). */
export type Prijenos = (url: string, init?: {
  method?: string;
  headers?: Record<string, string> | HeadersInit;
  body?: string | null | BodyInit;
  signal?: AbortSignal | null;
  keepalive?: boolean;
}) => Promise<PrijenosOdgovor>;

/** Mjesta u Lekti koja salju mrezni zahtjev, svako sa svojim prijenosom. */
export type PrijenosVrsta = 'provjera-postojanja' | 'obogacivanje-crossref' | 'domaci-korpus' | 'analitika-alata';

/** Hunspell pogon i rjecnik za hrvatsku pravopisnu provjeru (isti modul i iste datoteke kao u Lekti). */
export interface PravopisniPogon {
  /** Modul s `loadModule` (u Lekti dinamicki uvoz hunspell-asm). */
  ucitajHunspell: () => Promise<{ loadModule: () => Promise<any> }>;
  /** Bajtovi hr_HR.aff. */
  aff: () => Promise<Uint8Array>;
  /** Bajtovi hr_HR.dic. */
  dic: () => Promise<Uint8Array>;
}

const prijenosi = new Map<PrijenosVrsta, Prijenos>();
let pravopis: PravopisniPogon | null = null;

/** Postavi (ili s null ukloni) prijenos za jedno mjesto. */
export function postaviPrijenos(vrsta: PrijenosVrsta, prijenos: Prijenos | null): void {
  if (prijenos) prijenosi.set(vrsta, prijenos);
  else prijenosi.delete(vrsta);
}

/** Postavljeni prijenos za mjesto, ili null (tada se nista ne salje). */
export function zadaniPrijenos(vrsta: PrijenosVrsta): Prijenos | null {
  return prijenosi.get(vrsta) ?? null;
}

/** Postavi (ili s null ukloni) pravopisni pogon. */
export function postaviPravopisniPogon(pogon: PravopisniPogon | null): void {
  pravopis = pogon;
}

/** Postavljeni pravopisni pogon, ili null. */
export function zadaniPravopisniPogon(): PravopisniPogon | null {
  return pravopis;
}
