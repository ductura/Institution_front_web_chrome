import { pluralHr } from "../../../../../../src/lib/i18n/hr.ts";

/** The host's wording for the status bar and the submission rehearsal rows (prototype app.js, tools.js). */
export const statusHostHr = {
  selected: (words: number) => `označeno: ${words} ${pluralHr(words, "riječ", "riječi", "riječi")}`,
  pageJump: {
    title: "Idi na stranicu",
    label: "Stranica u trenutačnom prikazu",
    hint: "Broj stranice može se razlikovati od rednog broja lista. Prijelom pri izvozu može se promijeniti.",
    parts: "Dijelovi rada",
    tiles: "Sličice stranica",
    intro: "Uvod",
    body: "Početak teksta",
    notes: "Bilješke",
    literature: "Literatura",
    cover: "Naslovnica",
    contents: "Sadržaj",
    unnamed: "Bez broja",
    sheet: (index: number) => `list ${index}`,
    go: "Prikaži",
    back: "Vrati se na prethodno mjesto",
    changed: "Raspored stranica se promijenio. Odaberite stranicu ponovno.",
    none: "Za odabir stranice u izborniku Prikaz uključite razmake između stranica.",
  },
  noHoles: "ništa za provjeru",
  // IDE-R13: the counts beside the words; the opened panel is part of each button's name.
  counts: {
    cites: (n: number) => pluralHr(n, "navod", "navoda", "navoda"),
    holes: (_: number) => "za provjeru",
    comments: (n: number) => pluralHr(n, "komentar", "komentara", "komentara"),
    open: { cites: "otvori Literaturu", holes: "otvori Pregled", comments: "otvori Komentare" },
  },
  // S1 (prototype features.js noteSelf): "Poruka sebi" at the right edge of the status bar; the same note ResumeCard shows.
  selfNote: {
    open: "Poruka sebi",
    openHint: "Jedna rečenica za sljedeći put",
    lead: "Jedna rečenica za sljedeći put. Kursor će Vas čekati u odlomku u kojem sada pišete.",
    label: "Poruka",
    placeholder: "npr. sutra: dovrši primjer u 2.2",
    where: "Ostaje samo na ovom uređaju uz ovaj rad. Ne šalje se poslužitelju i nastavnik je ne vidi.",
    save: "Spremi",
    remove: "Obriši",
    close: "Zatvori",
    saved: "Poruka je spremljena na uređaju za sljedeći put.",
    removed: "Poruka je obrisana.",
    notKept: "Poruka nije spremljena na uređaju: preglednik ne dopušta spremanje.",
    empty: "Upišite poruku ili zatvorite prozor.",
  },
  /** The row's detail while the server or the owner has not given the data (never a guess). */
  unavailable: "Podatak se trenutačno ne može pročitati.",
  uncitedNone: "Svi izvori su citirani.",
  noSources: "Još nema izvora u radu.",
  uncited: (count: number) => `Necitirano: ${count}.`,
  // IDE-F3-WEB-PREDAJA-BLOK: sources are there, but the text points at none of them.
  noCitations: (count: number) => `U tekstu još nema navoda izvora. Necitirano: ${count}.`,
  // WEB-NUZ-PREDAJA-1 (P-16): the rehearsal's rows from what the server holds, or why they cannot say.
  proofsLoading: "Provjeravam zatražene potvrde…",
  proofsUnavailable: "Zatražene potvrde se trenutačno ne mogu pročitati.",
  proofsNone: "Mentor za sada nije zatražio potvrde.",
  proofsNoneOpen: "Nema otvorenih zahtjeva za potvrdu.",
  proofsOpen: (open: number, total: number) => `Još ${open} od ${total} čeka potvrdu.`,
  facultyRulesNotYet: "Pravila fakulteta trenutačno nisu dostupna.",
  formsLoading: "Provjeravam izjavu na poslužitelju…",
  formsNotRequired: "Zadatak ne traži obrazac izjave.",
  formsNone: "Obrazac izjave još nije objavljen.",
  formsOf: (formId: string, version: number) => `Obrazac izjave: ${formId}, verzija ${version}.`,
} as const;
