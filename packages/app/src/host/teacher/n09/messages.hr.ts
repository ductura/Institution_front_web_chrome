// N-09 "Reprodukcija rada" (WEB-2159, PARITET N-09): interface text as in the prototype and INVENTAR-nastavnik 3.10.
import { pluralHr } from "@/lib/i18n/hr";

export const n09Messages = {
  title: "Reprodukcija rada",
  backToWork: "Natrag na rad",
  intro: "Ovo je nastanak rada, promjenu po promjenu. Služi razgovoru o radu, ne ocjeni. Bez vremenske osi i bez trajanja.",
  /** For a record that carries sessions: the sessions show the day and the minutes the server took them, nothing finer. */
  introSessions: "Ovo je nastanak rada, promjenu po promjenu. Služi razgovoru o radu, ne ocjeni. Bez vremenske osi unutar sesije.",
  foot: "Isti prikaz vide student, mentor i nastavnik zadatka. Reprodukciju smijete gledati i prije predaje; student to zna iz obavijesti o zadatku.",
  loading: "Učitavam promjene rada…",
  error: "Promjene rada trenutačno nije moguće učitati. Pokušajte ponovno.",
  retry: "Pokušaj ponovno",
  empty: "Nema promjena za prikaz: rad još nije započet.",
  controlsLabel: "Kontrole reprodukcije",
  play: "Pokreni",
  stop: "Zaustavi",
  previous: "Prethodna promjena",
  next: "Sljedeća promjena",
  speed: "Brzina",
  jump: "Skok na",
  /** A record with no sessions (an older record, or one the server gave none for): the jump stays unavailable. */
  jumpUnavailable: "nedostupno",
  jumpNote: "Skok na sesiju nije dostupan: zapis ne nosi sesije.",
  /** REPRO-SESIJE-WEB: the jump is real when the record carries sessions (evidence.replay.post `sessions`). */
  jumpChoose: "Odaberi sesiju",
  jumpOption: (n: number, date: string): string => `Sesija ${n}, ${date}`,
  sessionsTitle: "Sesije pisanja",
  sessionsIntro: "Rad je pisan u više otvaranja. Sesija je jedno otvaranje rada; vrijeme je kad je poslužitelj primio prvi i zadnji dio zapisa, u cijelim minutama.",
  sessionRow: (n: number, date: string, minutes: string): string => `Sesija ${n}: ${date}, ${minutes}`,
  sessionLength: (minutes: number | null): string => (minutes === null ? "manje od minute" : `oko ${minutes} min`),
  sessionChanges: (first: number, last: number): string => (first === last ? `promjena ${first}` : `promjene ${first} do ${last}`),
  sessionGo: (n: number): string => `Skoči na sesiju ${n}`,
  sessionNow: "Sada je prikazana ova sesija.",
  playWhole: "Cijeli rad",
  playOne: "Jedna sesija",
  playScope: "Što se reproducira",
  playSession: "Sesija",
  sessionOnlyNote: (n: number): string => `Reproducira se samo sesija ${n}.`,
  markersLabel: "Granice sesija",
  markerLabel: (n: number): string => `Sesija ${n}`,
  markersNote: (list: string): string => `Sesije počinju na promjenama: ${list}.`,
  timeNote: "Vrijeme sesije služi snalaženju u zapisu; ne mjeri ni tempo ni trud.",
  keys: "Prečaci: razmak pokreće i zaustavlja, strelice lijevo i desno mijenjaju promjenu, Home i End vode na prvu i zadnju promjenu.",
  slider: "Promjena",
  sliderValue: (n: number, total: number): string => `Promjena ${n} od ${total}`,
  sourceLead: "izvor ove promjene:",
  sourceTyped: "utipkano",
  sourcePasted: "zalijepljeno",
  sourceGap: "praznina u zapisu",
  /** ED-REPRODUKCIJA-VIDEO: the marks on the track, named by their change and characters only. */
  marksLabel: "Oznake na crti",
  markPaste: (n: number, chars: string): string => `Zalijepljeno, promjena ${n}, ${chars}`,
  markDelete: (n: number, chars: string): string => `Veće brisanje, promjena ${n}, ${chars}`,
  chars: (n: number): string => `${n} ${pluralHr(n, "znak", "znaka", "znakova")}`,
  legendPaste: "zalijepljeno",
  legendDelete: "veće brisanje",
  legendSession: "početak sesije",
  pauseAtMarks: "Zastani na oznakama",
  /** ED-REPRODUKCIJA-VIDEO C: the layout of the replay prototype; the card of a mark and the totals, facts only. */
  position: (session: number | null, percent: number): string => (session === null ? `${percent} %` : `Sesija ${session}, ${percent} %`),
  sideLabel: "Činjenice o radu",
  eventPaste: "Zalijepljeno",
  eventDrop: "Ispušteno",
  eventDelete: "Obrisana veća cjelina",
  eventChars: (chars: string): string => `${chars} odjednom`,
  /** The citation is read from the finished work, so the sentence says so: at the change shown it may not be there yet. */
  eventCited: (cited: "yes" | "no" | "gone", many: boolean): string => {
    if (cited === "gone") return many ? "Ti odlomci nisu u završnoj verziji." : "Odlomak nije u završnoj verziji.";
    const of = many ? "tih odlomaka" : "odlomka";
    return cited === "yes" ? `U završnoj verziji ${of} naveden je izvor.` : `U završnoj verziji ${of} nije naveden izvor.`;
  },
  eventLater: (later: number, many: boolean): string => {
    if (later === 0) return many ? "Ti odlomci poslije nisu mijenjani." : "Odlomak poslije nije mijenjan.";
    return `${many ? "Ti odlomci su" : "Odlomak je"} poslije mijenjan${many ? "i" : ""} još ${later} ${pluralHr(later, "put", "puta", "puta")}.`;
  },
  eventGo: "Nastavi",
  totalsTitle: "Ovaj rad ukupno",
  totalsSessions: (n: number): string => pluralHr(n, "sesija", "sesije", "sesija"),
  totalsChanges: (n: number): string => pluralHr(n, "promjena", "promjene", "promjena"),
  sideSessionsTitle: "Sesije",
  /** The sessions as lanes (Daniel 10. 12.): across is the order of the changes, not the clock (no time axis inside a session). */
  lanesNote: "Svaki redak je jedna sesija, a u njemu riječi redom promjena.",
  lanesLegend: "Oznake",
  lanesDeleted: "obrisano",
  lanesPasted: "zalijepljeno",
  lanesPastedBig: (n: number) => `${n} i više znakova odjednom`,
  laneJump: "skok na početak sesije",
  laneWords: (n: number) => `Riječi sesije ${n}`,
  /** Each session has its own play button (Daniel 10. 12.): it plays that session alone, from its start. */
  lanePlay: (n: number) => `Reproduciraj samo sesiju ${n}`,
  laneStop: (n: number) => `Zaustavi reprodukciju sesije ${n}`,
  moreTitle: "Kontrole i napomene",
} as const;
