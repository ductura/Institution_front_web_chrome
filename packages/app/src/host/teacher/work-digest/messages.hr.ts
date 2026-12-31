// NTE-RS-1 "Sažetak rada na jednoj stranici": interface text. Every indicator says what it counts and what it does not
// mean; nothing here ranks, scores or judges the student (Ductus PRODUCT §5). The record never speaks to who wrote the text.
import { countHr, pluralHr } from "../../../../../../src/lib/i18n/hr";

const deviations = (n: number): string => countHr(n, "odstupanje", "odstupanja", "odstupanja");

export const workDigestMessages = {
  heading: "Sažetak rada na jednoj stranici",
  intro: "Pet pokazatelja rada kakav je sada, svaki s objašnjenjem. Nijedan nije ocjena i nijedan ne blokira predaju.",
  listLabel: "Pokazatelji rada",
  loading: "Učitavam tekst rada za sažetak…",
  unavailable: "Trenutačno nije dostupno.",
  copy: "Stavi sažetak u međuspremnik",
  copied: "Sažetak je u međuspremniku.",
  copyFailed: "Stavljanje u međuspremnik nije uspjelo.",
  /** R-27 */
  derived: "Vrijeme pisanja izvedeno je iz zapisa.",
  /** Under a figure: what it is, in a few words; the whole explanation stands in the list. */
  glance: {
    words: "riječi",
    wanted: (min: string | null, max: string | null): string =>
      min !== null && max !== null ? `riječi, traži se ${min} do ${max}` : min !== null ? `riječi, traži se najmanje ${min}` : max !== null ? `riječi, traži se najviše ${max}` : "riječi",
    time: (sessions: string): string => `pisanja, ${sessions}`,
    sources: "izvora s popisa navedeno",
    sourcesOf: (cited: number, listed: number): string => `${cited} od ${listed}`,
    lekta: "oblik rada, Lekta",
    look: (n: number): string => `${n} za pogledati`,
    fine: "Bez odstupanja",
    record: "zapis pisanja",
    whole: "Cjelovit",
    gaps: (n: number): string => countHr(n, "praznina", "praznine", "praznina"),
    missing: "Nije dostupno",
  },
  meaning: "Što brojke znače",
  title: { words: "Riječi", time: "Vrijeme", sources: "Izvori", lekta: "Lekta", record: "Zapis i potvrda" },
  words: {
    value: (n: number, shown: string): string => `${shown} ${pluralHr(n, "riječ", "riječi", "riječi")}`,
    range: (min: string | null, max: string | null): string =>
      min !== null && max !== null ? `Zadatak traži ${min} do ${max} riječi.` : min !== null ? `Zadatak traži najmanje ${min} riječi.` : `Zadatak traži najviše ${max ?? ""} riječi.`,
    rangeNone: "Zadatak ne traži opseg.",
    rangeUnknown: "Opseg koji zadatak traži trenutačno nije dostupan.",
    explain: "Lekta preskače naslove. Kad prepozna naslov popisa literature, preskače i tekst do sljedećeg naslova. Broj ne govori ništa o kvaliteti teksta.",
  },
  time: {
    detail: (sessions: string, from: string, to: string): string => `${sessions}, od ${from} do ${to}.`,
    explain: "Aktivno vrijeme uređivanja računa se izvan zabilježenih praznina. Stanke dulje od pet minuta ne ubrajaju se. Nije mjera truda ni vremena razmišljanja: čitanje i pisanje izvan editora ovdje se ne vide.",
  },
  sources: {
    value: (n: number): string => countHr(n, "citiran izvor", "citirana izvora", "citiranih izvora"),
    detail: (citations: number, listed: number, open: number): string =>
      `${countHr(citations, "navod", "navoda", "navoda")} u tekstu, ${countHr(listed, "izvor", "izvora", "izvora")} na popisu rada${open === 0 ? "." : `, ${countHr(open, "navod", "navoda", "navoda")} bez izvora s popisa.`}`,
    explain: "Broje se navodi umetnuti u editoru i izvori na popisu rada. Navod napisan kao običan tekst ovdje se ne broji. Broj izvora ne govori jesu li prikladni.",
  },
  lekta: {
    value: (n: number): string => (n === 0 ? "bez odstupanja" : deviations(n)),
    checked: "Provjereni su naslovi, opseg, sadržaj, slike i tablice te dosljednost.",
    noRange: "Provjereni su naslovi, sadržaj, slike i tablice te dosljednost; opseg nije provjeren jer zadatak trenutačno nije dostupan.",
    explain: "Lekta provjerava oblik rada, iste provjere koje student vidi u editoru. Obavezni dijelovi rada prema pravilima fakulteta ovdje nisu provjereni. Odstupanje je za pogledati i ne blokira predaju.",
  },
  record: {
    complete: "Zapis je cjelovit",
    gaps: (n: number): string => `Zapis ima ${countHr(n, "prazninu", "praznine", "praznina")}`,
    receipt: (version: number, at: string, continuous: boolean): string =>
      `Potvrda predaje za verziju ${version}, predano ${at}; ${continuous ? "zapis do predaje bez praznina" : "zapis do predaje s prazninama"}.`,
    noReceipt: "Rad još nije predan, pa potvrde predaje nema.",
    receiptUnknown: "Potvrda predaje trenutačno nije dostupna.",
    explain: "Zapis čine odsječci koje je poslužitelj primio i spremio nepromijenjene; praznina znači da odsječci između dviju verzija nisu stigli. Potvrdu predaje izdaje i potpisuje poslužitelj; ova stranica prikazuje njezin sadržaj, a potpis ne provjerava. Zapis pokazuje kako je tekst nastajao u editoru i ništa ne tvrdi o osobi koja ga je pisala.",
  },
} as const;
