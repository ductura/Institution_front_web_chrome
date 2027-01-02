import type { ChangeKind } from "./display";
// N-09 "Reprodukcija rada" (WEB-2159, PARITET N-09): interface text as in the prototype and INVENTAR-nastavnik 3.10.
import { pluralHr } from "@/lib/i18n/hr";

export const n09Messages = {
  title: "Reprodukcija rada",
  importMarked: "Tekst s oznakom uvoza",
  importSpoken: "Tekst s oznakom uvoza. U ovom zapisu nema podataka o nastanku sadržaja prije uvoza.",
  importId: "Odlomak dobiva identifikator",
  checkedThrough: (last: number) => `Učitani zapis provjeren je do promjene ${last}.`,
  checkedWithGaps: (last: number) => `U učitanom zapisu ima praznina. Posljednja provjerena promjena je ${last}.`,
  checkedUntilBreak: (last: number) => `Zbog praznine u zapisu provjera se zaustavila nakon promjene ${last}.`,
  beginningLabel: "Tekst iz prvog dijela zapisa",
  beginningNote: "Učitavanje još traje. Prikazan je tekst iz prvog dijela zapisa. Cijeli zapis još nije provjeren.",
  withheld: "Zapis nastajanja vidi se kad se prikažu imena studenata.", // nacrt (ARH-S8c)
  singleStep: "Nedovoljno podataka za usporedbu koraka. Zabilježen je samo jedan korak.",
  mode: "Način reprodukcije",
  modes: { smart: "Pametno", steady: "Ravnomjerno", brief: "Sažeto" },
  timing: "Pametno usporava na oznakama. Sažeto ubrzava dijelove između oznaka. Ravnomjerno prikazuje promjene stalnom brzinom. Razmaci ne prikazuju stvarno vrijeme pisanja.",
  replacement: "Izmjena",
  replacementNote: " Novi dio izmjene označen je plavo. Zalijepljeni tekst označen je ljubičasto.",
  backToWork: "Natrag na rad",
  back: {
    work: null,
    comment: "Natrag na komentar",
    review: "Natrag na pregled rada",
    summary: "Natrag na sažetak procesa",
    comparison: "Natrag na usporedbu",
    studio: "Natrag u Studio",
    receipt: "Natrag na predani rad",
    submitted: "Natrag na predani rad",
    submission: "Natrag na pregled prije predaje",
    history: "Natrag na povijest rada",
    mentor: "Natrag na usporedbu",
  },
  /** The window opened from the page of the replay itself goes back to that page. */
  backToReplay: "Natrag na reprodukciju rada",
  targetMissing: "Odabrano mjesto nije dostupno u ovom zapisu. Možete pregledati cijeli rad.",
  sessionApproximation: "Prikazan je početak sesije. Točna promjena nije zabilježena uz ovo mjesto.",
  intro: "Ovo je nastanak rada, promjenu po promjenu. Služi razgovoru o radu, ne ocjeni. Bez vremenske osi i bez trajanja.",
  /** For a record that carries sessions: the sessions show the day and the minutes the server took them, nothing finer. */
  introSessions: "Nastanak rada, promjenu po promjenu.",
  /** R-1: true because both roles open this same component with the same record. */
  noHidden: "Student i nastavnik u reprodukciji vide iste podatke o nastanku rada.",
  shapeUnavailable: "Oblik lista nije dostupan. Prikazan je uobičajeni list.",
  foot: "Reprodukciju smijete gledati i prije predaje. Student to zna iz obavijesti o zadatku.",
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
  sessionsIntro: "Rad je pisan u više otvaranja. Sesija je jedno otvaranje rada; vrijeme je kad je poslužitelj primio prvi i zadnji dio zapisa, u cijelim minutama. Trajanje je izvedeno iz ta dva vremena.",
  sessionRow: (n: number, date: string, minutes: string): string => `Sesija ${n}: ${date}, ${minutes}`,
  sessionLength: (minutes: number | null): string => (minutes === null ? "manje od minute" : `oko ${minutes} min`),
  sessionChanges: (first: number, last: number): string => (first === last ? `promjena ${first}` : `promjene ${first} do ${last}`),
  sessionGo: (n: number): string => `Skoči na sesiju ${n}`,
  sessionNow: "Sada je prikazana ova sesija.",
  markersLabel: "Granice sesija",
  markerLabel: (n: number): string => `Sesija ${n}`,
  markersNote: (list: string): string => `Sesije počinju na promjenama: ${list}.`,
  timeNote: "Vrijeme sesije služi snalaženju u zapisu; ne mjeri ni tempo ni trud.",
  keys: "Prečaci: razmak pokreće i zaustavlja, strelice lijevo i desno mijenjaju promjenu, a nad retkom riječi sesije pomiču taj redak, Home i End vode na prvu i zadnju promjenu.",
  slider: "Promjena",
  sliderValue: (n: number, total: number): string => `Promjena ${n} od ${total}`,
  sourceLead: "izvor ove promjene:",
  sourceTyped: "upisano",
  sourcePasted: "zalijepljeno",
  // PASTE-IZVOR: an observation of the editor about the clipboard, with the note that it proves no authorship.
  sourcePastedFrom: {
    word: "zalijepljeno, editor opazio: uređivač teksta (nije dokaz autorstva)",
    web: "zalijepljeno, editor opazio: web (nije dokaz autorstva)",
    other: "zalijepljeno, editor opazio: običan tekst (nije dokaz autorstva)",
  },
  sourceGap: "praznina u zapisu",
  /** R-143: said beside the mark of a gap, with no guess and no weighing. */
  gapCause: "Uzrok nepoznat.",
  /** R-132: the minute of the last receipt with no break in the received record before it. */
  completeUntil: (at: string): string => `Primljeni zapis potpun je do ${at}.`,
  /** R-132: said when no receipt before the first break can be named; it cannot know what is still on the device. */
  received: (at: string): string => `Poslužitelj je primio zapis do ${at}.`,
  /** ED-REPRODUKCIJA-VIDEO: the marks on the track, named by their change and characters only. */
  marksLabel: "Oznake na crti",
  markPaste: (n: number, chars: string): string => `Zalijepljeno, promjena ${n}, ${chars}`,
  markDelete: (n: number, chars: string): string => `Veće brisanje, promjena ${n}, ${chars}`,
  chars: (n: number): string => `${n} ${pluralHr(n, "znak", "znaka", "znakova")}`,
  legendPaste: "zalijepljeno",
  legendDelete: "veće brisanje",
  legendSession: "početak sesije",
  pauseAtMarks: "Zastani na oznakama",
  pauseBetweenSessions: "Zastani između sesija",
  // The deck of the replay (REP-1): the transport, the count of changes and the one restart.
  panelTitle: "Tijek pisanja",
  transportLabel: "Kretanje kroz reprodukciju",
  first: "Na početak",
  last: "Na kraj",
  stepBack: "Prethodna promjena",
  stepForward: "Sljedeća promjena",
  restart: "Reproduciraj od početka",
  options: "Postavke",
  prevMarked: "Prethodna označena promjena",
  nextMarked: "Sljedeća označena promjena",
  scopeChipWhole: "Cijeli rad",
  scopeChip: (ordinal: number | null): string => (ordinal === null ? "Obrisani odlomak" : `Odlomak ${ordinal}`),
  /** ED-REPRODUKCIJA-VIDEO C: the layout of the replay prototype; the card of a mark and the totals, facts only. */
  position: (session: number | null, percent: number): string => (session === null ? `${percent} %` : `Sesija ${session}, ${percent} %`),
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
  sideSessionsTitle: "Sesije",
  /** The sessions as lanes (Daniel 10. 12.): across is the order of the changes, not the clock (no time axis inside a session). */
  lanesLegend: "Oznake",
  lanesDeleted: "obrisano",
  lanesPastedBig: (n: number) => `više od ${n} znakova odjednom`,
  laneJump: "skok na početak sesije",
  laneWords: (n: number) => `Riječi sesije ${n}`,
  /** Each session has its own play button (Daniel 10. 12.): it plays that session alone, from its start. */
  lanePlay: (n: number) => `Reproduciraj samo sesiju ${n}`,
  laneStop: (n: number) => `Zaustavi reprodukciju sesije ${n}`,
  moreTitle: "Kontrole i napomene",
  /** ED-REPRODUKCIJA-RED (Daniel 11. 12.): the replay opens in its own window over the whole screen. */
  popTitle: "Reprodukcija cijelog rada",
  resumePosition: (n: number) => `Nastavi od promjene ${n}`,
  popNote: "Rad se otvara preko cijelog zaslona i piše se pred vama, promjenu po promjenu.",
  popOpen: "Reproduciraj cijeli rad",
  popClose: "Zatvori",
  // Top bar of the replay window (REP-1): the brand, the title and the tools whose work other steps wire in.
  barBrand: "Ductura",
  barTitle: "Reprodukcija",
  barTools: "Prikaz",
  barCompare: "Usporedi",
  barCompareLabel: "Usporedi verzije",
  barSearch: "Pretraži zapis",
  barSearchShort: "Pretraži",
  barLook: "Izgled",
  barPrevious: "Natrag na prethodni pogled",
  barPreviousShort: "Prethodni pogled",
  barTextOnly: "Samo tekst",
  changeWord: "Promjena",
  popLegend: "Što znače oznake",
  /** What each kind of a change stands for, beside its icon and its word. */
  legendKinds: {
    type: "Tekst upisan u radu.",
    add: "Tekst dodan u rad, a zapis ne kaže da je upisan u Ducturi. Tako se bilježe i neke mobilne tipkovnice.",
    replace: "Dio teksta zamijenjen drugim.",
    delete: "Tekst uklonjen iz rada.",
    change: "Tekst zamijenjen ili uklonjen, a zapis ne kaže čime. Tako se bilježe ispravci iz provjera, pronađi i zamijeni te poništavanje.",
    paste: "Tekst koji je u rad došao lijepljenjem ili ispuštanjem.",
    suggestion: "Izmjena iz prihvaćenog prijedloga.",
    studio: "Tekst prenesen iz Studija.",
    restore: "Vraćena ranija verzija rada ili jedan njezin odlomak.",
    paragraph: "Dodan prazan odlomak.",
    insert: "Slika, graf ili formula dodana, uklonjena ili zamijenjena.",
    format: "Promijenjen je oblik teksta, a ne riječi.",
  },
  popKeyPasted: "Ljubičasto podložen tekst na listu",
  popKeyPastedNote: "Tekst koji je u rad došao lijepljenjem ili ispuštanjem i još je u njemu.",
  popKeyGone: "Crveno precrtan tekst na listu",
  popKeyGoneNote: "Ono što prikazana promjena briše.",
  popKeyNote: "Podignuti broj u tekstu",
  popKeyNoteNote: "Bilješka. Njezin tekst stoji na dnu lista.",
} as const;

// Strings of the replay's display tools (REP-5): "Aa", "Samo tekst", "Prati promjenu", "Prati promjene" and the phone's change row.

export const displayMessages = {
  showOrigin: "Pokaži nastanak",
  sentenceTitle: "Nastanak rečenice",
  sentenceChoose: "Odaberite rečenicu iz prikazanog odlomka",
  sentenceBefore: "Prije",
  sentenceAfter: "Poslije",
  sentenceSlider: "Promjene odabrane rečenice",
  sentenceJump: (n: number) => `Prikaži promjenu ${n} u radu`,
  sentencePartial: "Raniji oblik ove rečenice nije moguće pouzdano povezati s prikazanim tekstom.",
  sentenceEmpty: "Do ovog koraka nema izdvojenih promjena za ovu rečenicu.",
  tint: "Istakni upisani tekst bojom",
  lookSheet: "Papir",
  lookSheetLight: "Svijetli",
  lookSheetDark: "Tamni",
  lookSize: "Veličina teksta",
  lookPercent: (zoom: number): string => `${Math.round(zoom * 100)} %`,
  follow: "Prati promjenu",
  paragraphTitle: (ordinal: number | null): string => (ordinal === null ? "Prati promjene, obrisani odlomak" : `Prati promjene, odlomak ${ordinal}`),
  studioOrigin: "U ovoj je promjeni dodan odlomak pri uvozu iz Studija. Zapis ne potvrđuje tko je stvorio sadržaj.",
  studioNextImport: "Prva zabilježena promjena teksta ovog odlomka nakon unosa iz Studija također je uvoz.",
  studioTextChange: "Prva zabilježena promjena teksta ovog odlomka nakon uvoza iz Studija.",
  paragraphHint: "Odaberite za pregled nastanka ovog dijela.",
  paragraphOnly: "Reproduciraj samo ovaj odlomak",
  paragraphOnlyNote: "Samo promjene ovog odlomka",
  paragraphWhole: "Natrag na cijeli rad",
  paragraphWholeNote: "Sve promjene redom",
  paragraphChanges: "Promjene ovog odlomka",
  paragraphNone: "Ovaj odlomak nema promjena u zapisu.",
  paragraphChange: (n: number): string => `Promjena ${n}`,
  kind: { replace: "Izmjena", insert: "Upisano u Ducturi", paste: "Lijepljenje", remove: "Brisanje" } satisfies Record<ChangeKind, string>,
  rowStart: "Početak",
  rowStartNote: "Otvori tijek pisanja",
  rowPlace: (chapter: string | null, ordinal: number | null, at: string): string =>
    [...(chapter === null ? [] : [chapter]), ordinal === null ? "obrisani odlomak" : `odlomak ${ordinal}`, at].join(", ").replace(/^./, (c) => c.toUpperCase()),
  drawerClose: "Zatvori tijek pisanja",
} as const;

// The right panel "Tijek pisanja" of the replay (REP-3): tabs, change list, words, sessions, bookmarks. No separator dots.

export const panelMessages = {
  tabsLabel: "Prikaz tijeka pisanja",
  tabChanges: "Promjene",
  tabWords: "Riječi",
  tabSessions: "Sesije",
  tabBookmarks: "Oznake",
  tabCount: (label: string, count: number): string => `${label}, ${count}`,

  // Changes
  listLabel: "Zapis promjena po skupinama",
  noChanges: "Nema promjena za prikaz.",
  kindStudio: "Iz Studija",
  kindType: "Upisano u Ducturi",
  kindAdded: "Dodavanje teksta",
  kindChanged: "Izmjena, izvor nije opažen",
  kindPaste: "Lijepljenje",
  kindDelete: "Brisanje",
  kindReplace: "Izmjena",
  kindFormat: "Oblikovanje",
  paragraph: (ordinal: number | null): string => (ordinal === null ? "Obrisani odlomak" : `Odlomak ${ordinal}`),
  /** "Teorijski okvir, odlomak 7", or the paragraph alone where the work has no chapters. */
  place: (chapter: string | null, ordinal: number | null): string =>
    (chapter === null ? panelMessages.paragraph(ordinal) : `${chapter}, ${ordinal === null ? "obrisani odlomak" : `odlomak ${ordinal}`}`),
  session: (n: number): string => `Sesija ${n}`,
  /** "Lijepljenje, Odlomak 2, promjena 235": the name of a change entry for a screen reader. */
  entryName: (title: string, where: string, first: number, last: number): string =>
    `${title}, ${where}, ${first === last ? `promjena ${first}` : `promjene ${first} do ${last}`}`,
  range: (first: number, last: number): string => (first === last ? `${first}` : `${first}–${last}`),
  removedMark: "−",
  insertedMark: "+",
  before: "Prije",
  after: "Poslije",
  beforeLabel: "Prikaži stanje prije ove promjene",
  afterLabel: "Prikaži stanje poslije ove promjene",
  repeat: "Ponovi",
  repeatLabel: "Ponovi ovu promjenu",
  showEarlier: "Prikaži ranije promjene",

  // Words
  wordsEmpty: "U ovoj promjeni nema novih riječi.",
  wordKindText: "Dodano",
  wordKindPaste: "Zalijepljeno",
  wordKindDelete: "Uklonjeno",
  wordLabel: (kind: string, word: string, change: number): string => `${kind}: ${word}, promjena ${change}`,
  earlierWords: "Prikaži ranije riječi",
  moreWords: "Prikaži još riječi",
  wholeWork: "Cijeli rad",

  // Sessions
  sessionsEmpty: "Ovaj zapis ne nosi sesije.",

  // Bookmarks
  addBookmark: "Dodaj oznaku",
  removeBookmark: "Ukloni oznaku",
  addBookmarkTitle: "Dodaj oznaku (B)",
  bookmarksEmptyTitle: "Označite promjenu",
  bookmarksEmpty: "Vratite se na odabrano mjesto tijekom razgovora o radu. Oznake ostaju samo dok je ova stranica otvorena.",
  bookmarksLead: "Oznake ostaju dostupne samo dok je ova stranica otvorena.",
  bookmarkOwn: "Moja oznaka",
  moreMarks: "Prikaži još oznaka",
  removeBookmarkN: (n: number): string => `Ukloni oznaku ${n}`,
  bookmarkCount: (n: number): string => `${n} ${pluralHr(n, "oznaka", "oznake", "oznaka")}`,
  counted: (label: string, count: number): string => `${label} (${count})`,
  csvDownload: "Preuzmi popis (CSV)",
  csvFile: "promjene.csv",
  csvHead: ["Od promjene", "Do promjene", "Sesija", "Vrsta", "Obrisano", "Uneseno"],
} as const;

// Strings of the replay rail (REP-2): the session labels, the three kinds of mark, the packs, the preview and the legend.

export const railMessages = {
  /** The label of a session over the track, and its short form where the segment is narrower than 56 px. */
  sessionLabel: (n: number): string => `Sesija ${n}`,
  sessionShort: (n: number): string => `S${n}`,
  jumpToSession: (n: number): string => `Skoči na sesiju ${n}`,
  markReplace: (n: number, chars: string): string => `Izmjena, promjena ${n}, ${chars}`,
  pack: (count: number, from: number, to: number): string => `${count} bliske promjene, od ${from} do ${to}`,
  packPicker: "Bliske promjene",
  legendLabel: "Vrste oznaka",
  legendPaste: "Lijepljenje",
  legendDelete: "Brisanje",
  legendReplace: "Izmjena",
  legendRestore: "Vraćanje iz verzije",
  legendStudio: "Iz Studija",
  legendSuggestion: "Prihvaćen prijedlog",
  legendEmpty: "Nema takvih oznaka u ovom radu.",
  note: "Ritam pisanja ne govori ništa o autorstvu ni o trudu.",
  previewStart: "Stanje prije prve promjene",
  previewChange: (n: number): string => `Promjena ${n}`,
  previewNear: (count: number): string => `Bliske promjene, ${count}`,
  kindPaste: "Lijepljenje",
  kindDelete: "Brisanje",
  kindReplace: "Izmjena",
  chars: n09Messages.chars,
} as const;

// REP-4: the words of the search dialog, the help dialog and the shortcuts, as in the prototype's own dialogs.
export const searchMessages = {
  sameTitle: (title: string, order: number, total: number) => `${title} (${order} od ${total})`,
  searchTitle: "Pretraži zapis",
  searchLabel: "Traži riječi u zapisu",
  searchPlaceholder: "Riječ ili dio rečenice",
  searchHint: "Pretražite i izraze koji su poslije obrisani. Rezultati idu do predaje rada.",
  noResults: "Nema promjena s tim riječima.",
  resultsCount: (total: number, shown: number): string => (shown < total ? `Broj rezultata: ${total}, prikazano prvih ${shown}` : `Broj rezultata: ${total}`),
  /** After the place of a result, for a reader who does not see its number and its icon. */
  hitWhat: (index: number, removed: boolean): string => `, promjena ${index}, ${removed ? "uklonjeno" : "dodano"}`,
  helpTitle: "Pomoć i prečaci",
  helpButtonNote: "Kad je odabran gumb, razmaknica aktivira taj gumb.",
  helpNote: "Prečaci ne rade dok pišete u polju za unos.",
} as const;

type Shortcut = { label: string; keys: readonly string[] };

/** The shortcuts in the order the help lists them; the same keys `keyAction` (model.ts) takes. */
export const SHORTCUTS: readonly Shortcut[] = [
  { label: "Pokreni ili pauziraj", keys: ["Razmak"] },
  { label: "Korak unatrag ili naprijed", keys: ["←", "→"] },
  { label: "Prethodna ili sljedeća oznaka", keys: ["Shift", "←", "→"] },
  { label: "Početak ili kraj", keys: ["Home", "End"] },
  { label: "Reproduciraj od početka", keys: ["R"] },
  { label: "Pretraži zapis", keys: ["/"] },
  { label: "Dodaj ili ukloni oznaku", keys: ["B"] },
  { label: "Samo tekst", keys: ["F"] },
  { label: "Pomoć i prečaci", keys: ["?"] },
  { label: "Prati promjene odlomka", keys: ["Enter"] },
  { label: "Zatvori prikaz", keys: ["Esc"] },
];

// The kinds of a change, one word each in the list, on the track and in a session's summary (REPRODUKCIJA-IZGLED-2).
export const kindMessages = {
  title: {
    type: "Upisano u Ducturi", add: "Dodavanje teksta", replace: "Izmjena", delete: "Brisanje", change: "Izmjena, izvor nije opažen", paste: "Lijepljenje", suggestion: "Prihvaćen prijedlog",
    studio: "Iz Studija", restore: "Vraćanje iz verzije", paragraph: "Novi odlomak", insert: "Slika ili formula", format: "Oblikovanje",
  },
  done: {
    type: "upisano", add: "dodano", replace: "izmijenjeno", delete: "izbrisano", change: "izmijenjeno, izvor nije opažen", paste: "zalijepljeno", suggestion: "prijedlog",
    studio: "iz Studija", restore: "vraćeno", paragraph: "novi odlomak", insert: "slika ili formula", format: "oblikovano",
  },
  filterLabel: "Prikaži samo",
  filterButton: (title: string, count: number): string => `${title} ${count} ${pluralHr(count, "promjena", "promjene", "promjena")}`,
  filterEmpty: "Prikazana promjena nije među odabranima.",
  notInFinal: "Nije u završnoj verziji",
  beforeChapters: "Prije prvog poglavlja",
  submitted: (n: number): string => `Predana verzija ${n}`,
  countChanges: (n: number): string => `${n} ${pluralHr(n, "promjena", "promjene", "promjena")}`,
  wordsAdded: (n: number): string => `${n} ${pluralHr(n, "riječ dodana", "riječi dodane", "riječi dodano")}`,
  wordsRemoved: (n: number): string => `${n} ${pluralHr(n, "uklonjena", "uklonjene", "uklonjeno")}`,
  jumpToChange: (n: number): string => `Skoči na promjenu ${n}`,
} as const;

// The track, the repeat of a part, the copied link and the settings of the replay (REPRODUKCIJA-IZGLED-2).
export const trackMessages = {
  slider: "Položaj u zapisu",
  sliderSession: (n: number): string => `Položaj u sesiji ${n}`,
  valueText: (n: number, total: number, session: { number: number; date: string } | null, kind: string | null): string =>
    `${n09Messages.sliderValue(n, total)}${session === null ? "" : `, sesija ${session.number}, ${session.date}`}${kind === null ? "" : `, ${kind.toLowerCase()}`}`,
  lanes: "Sesije",
  lanesOpen: "Prikaži trake sesija",
  lanesClose: "Sakrij trake sesija",
  lanesNote: "Svaka sesija u svom redu",
  show: "Prikaži",
  hide: "Sakrij",
  trackTitle: "Traka",
  trackWhole: "Cijeli zapis",
  trackSession: "Samo ova sesija",
  repeatTitle: "Ponavljanje dijela",
  repeatChoose: "Odaberi",
  repeatOff: "Isključeno",
  repeatNone: "Bez ponavljanja",
  repeatChange: "Ova promjena",
  repeatSession: (n: number): string => `Sesija ${n}`,
  repeatRange: "Od promjene do promjene",
  repeatFrom: "Od promjene",
  repeatTo: "Do promjene",
  repeatSet: "Postavi",
  repeatInvalid: (total: number): string => `Upišite brojeve od 1 do ${total}, prvi manji ili jednak drugom.`,
  repeatOn: (from: number, to: number): string => (from === to ? `Promjena ${from}` : `Promjene ${from} do ${to}`),
  copyLink: "Stavi poveznicu na ovu promjenu u međuspremnik",
  copied: "Poveznica na ovu promjenu je u međuspremniku.",
  copyTitle: "Poveznica na ovu promjenu",
  copyNote: "Preglednik nije dopustio pristup međuspremniku. Označite poveznicu i prenesite je sami. Otvara se samo osobama koje rad već smiju vidjeti.",
  look: "Izgled",
  lookNote: "Tema i veličina teksta",
  help: "Pomoć i prečaci",
  open: "Otvori",
  go: "Idi",
  dialogClose: "Zatvori prozor",
  dialogUnsaved: "Ako zatvorite prozor, izgubit ćete ono što ste upisali.",
  dialogGoOn: "Nastavi pisati",
  dialogDiscard: "Odbaci i zatvori",
  mode: "Način",
  speedLabel: (times: string): string => `Brzina ${times} puta`,
  keys: "Tipke",
  keysNote: "Pokreni, natrag, naprijed, pretraži, samo tekst",
  keysList: ["razmak", "←", "→", "/", "F"],
  // What the prototype has no place for stands in a second dialog (Daniel, 22 Dec 2026).
  more: "Ostalo",
  workTitle: "Naslov rada",
  moreNote: "Papir, sve brzine, oznake i pomoć",
  allSpeeds: "Sve brzine",
  scopeTitle: "Što se reproducira",
  scopeLabel: (scope: string): string => `Što se reproducira: ${scope}`,
  scopeParagraph: "Samo ovaj odlomak",
  timeline: "Crta promjena s oznakama",
  timelineOpen: (n: number): string => `Otvori promjenu ${n} u reprodukciji`,
} as const;
