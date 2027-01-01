// WEB-2127 (paritet, desni panel, grupa „Pregled”): podprikazi Nacrt (Poslušaj),
// Pojmovnik i Provjere (odluka orkestratora 22. 11. 2026., INVENTAR §3.1).
export const pregledHr = {
  title: "Pregled",
  views: "Podprikazi Pregleda",
  allTools: "Svi alati pregleda",
  allToolsHint: "Nacrt, pojmovnik, ponavljanja, brojke, navodi i ostali alati",
  close: "Zatvori",
  pocetak: "Ima posla",
  nacrt: "Nacrt",
  upute: "Upute",
  pojmovnik: "Pojmovnik",
  provjere: "Provjere",
  homeWork: "Ima posla",
  homeNone: "Alati ovdje nisu našli ništa za pogledati.",
  homeUpdating: "Alati ponovno čitaju ovaj dio rada.",
  homeOk: (n: number) => `U redu (${n})`,
  homeOkState: "u redu",
  homeRead: "Za čitanje",
  homeReadNote: { nacrt: "prva rečenica svakog odlomka, s brojem riječi i navoda", savovi: "kraj jednog i početak sljedećeg poglavlja", pojmovnik: "pojmovi i kratice rada" },
  scope: "Opseg",
  scopeChapter: "Ovo poglavlje",
  scopeWork: "Cijeli rad",
  // prototype review2.js 91: a link that switches the scope chip to the whole work.
  wholeWorkChecks: "Cijeli rad i provjere predaje",
  noChapter: "Kursor nije u poglavlju; prikazuje se cijeli rad.",
  unavailable: "Pregled trenutačno nije dostupan. Tekst rada nije otvoren.",
  // ED-CIJELI (C-70): the quote check reads schema v4 only; an older work says so instead of hiding the card.
  quoteCheckNeedsV4: "Navodi prema izvoru: traži rad u novom obliku dokumenta.",
  // ED-72: tekstovi „Obrnutog nacrta” doslovno iz prototipa (right.js firstLines, features.js).
  nacrtIntro: "Prva rečenica svakog odlomka. Ako se ovako čita kao argument, odlomci su dobro složeni.",
  nacrtEmpty: "Ovdje još nema odlomaka.",
  words: (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? "riječ" : "riječi"}`,
  citations: (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? "navod" : "navoda"}`,
  longFirstTag: (n: number) => `${n} riječi`,
  longFirst: (n: number) => `Prva rečenica ima ${n} riječi; glavna misao se gubi.`,
  flags: { noCitations: "bez navoda", oneSentence: "jedna rečenica", longParagraph: "dug odlomak" },
  listen: "Poslušaj",
  listenStop: "Stani",
  listenPause: "Pauza",
  listenResume: "Nastavi",
  listenRate: "Brzina čitanja",
  listenRateValue: (r: number) => `${String(r).replace(".", ",")}×`,
  listenEmpty: "Nema teksta za slušanje u ovom opsegu.",
  listenUnsupported: "Ovaj preglednik ne podržava čitanje naglas.",
  // prototype right.js 103: what the button reads, by the scope, beside "Poslušaj".
  listenChapter: "čita ovo poglavlje naglas",
  listenWork: "čita cijeli rad naglas",
  listenLocal: "Čitanje radi u pregledniku; Ductura ne šalje tekst nigdje.",
  glossaryIntro: "Vaš popis pojmova uz ovaj rad. Vidite samo Vi: ne ulazi u tekst, izvoz ni predaju.",
  termLabel: "Pojam ili kratica",
  definitionLabel: "Značenje",
  add: "Dodaj pojam",
  remove: "Ukloni",
  noTerms: "Još nema upisanih pojmova. Upišite prvi u polje iznad.",
  termsTitle: "Vaši pojmovi",
  termCount: (n: number) => `Pojam se pojavljuje u tekstu: ${n}`,
  termAbsent: "Pojam se još ne pojavljuje u tekstu.",
  // ED-124: prototype glossNext, each press goes to the next paragraph with the term.
  termWhere: "Gdje se koristi",
  termWhereLabel: (term: string) => `Gdje se koristi: ${term}, sljedeće mjesto u tekstu`,
  frequent: "Često u tekstu",
  frequentEmpty: "Nema dovoljno teksta za popis čestih riječi.",
  abbreviations: "Kratice u tekstu",
  abbreviationsEmpty: "U tekstu nema kratica.",
  abbreviationAdd: "Dodaj u pojmovnik",
  times: (n: number) => `${n}×`,
  maxTerms: "Pojmovnik je pun. Ukloni neki pojam da dodaš novi.",
  duplicate: "Taj pojam već postoji.",
  storageOff: "Pohrana u pregledniku nije dostupna; pojmovi se neće sačuvati.",
  // ED-74: Šavovi, Ponavljanja, Dosljednost (tools.js), Brojke bez izvora i Doslovni navodi (review2.js).
  savovi: "Šavovi",
  ponavljanja: "Ponavljanja",
  dosljednost: "Dosljednost",
  brojke: "Brojke bez izvora",
  navodi: "Doslovni navodi",
  seamIntro: "Kraj jednog i početak sljedećeg poglavlja. Čita li se drugo kao nastavak prvoga? Ako ne, dodajte rečenicu koja ih povezuje.",
  seamEnd: (chapter: string) => `Kraj: ${chapter}`,
  seamStart: (chapter: string) => `Početak: ${chapter}`,
  seamNoText: "još nema teksta",
  seamNone: "Rad još nema dva poglavlja.",
  repIntro: "Za pogledati, nije greška. Isti početak rečenice ili ista riječ mnogo puta zaredom umara čitatelja.",
  repStarts: "Počeci rečenica",
  repStartCount: (n: number) => `${n} ${plural(n, "rečenica počinje", "rečenice počinju", "rečenica počinje")} ovako`,
  repStartsNone: "Nijedan početak se ne ponavlja tri ili više puta.",
  repWords: "Najčešće riječi",
  repWordsNone: "Premalo teksta.",
  repWordFind: "Pokaži u tekstu",
  repWordsNote: "Pojmovi rada se smiju ponavljati. Pogledajte riječi koje nisu pojmovi.",
  dosIntro: "Isto zapisano na više načina. Odaberite jedan zapis i držite ga se. Navodi izvora nisu uključeni.",
  dosWays: (n: number) => `zapisano na ${n} ${plural(n, "način", "načina", "načina")}`,
  dosNone: "U ovom dijelu rada sve je zapisano na isti način.",
  dosOk: (names: readonly string[]) => `Dosljedno: ${names.join(", ")}.`,
  numIntro: "Rečenice s brojkom, postotkom ili iznosom u kojima nema navoda. Ako je podatak Vaš (iz vlastitog istraživanja ili tablice), to je u redu.",
  numNone: "Svaka rečenica s brojkom ima navod.",
  quoShare: (quoted: string, total: string) => `${quoted} od ${total} riječi su doslovni navodi`,
  quoCount: (n: number) => `${n} ${plural(n, "navod", "navoda", "navoda")} u navodnicima ili u zasebnom bloku. Rad se čita kao Vaš kad većinu izvora prepričate svojim riječima.`,
  quoLong: (n: number) => `Dulji od 40 riječi, a nisu u zasebnom bloku (${n})`,
  quoLongest: "Najdulji navodi",
  quoWords: (n: number, block: boolean) => `${n} ${plural(n, "riječ", "riječi", "riječi")}${block ? " (zaseban blok)" : ""}`,
  quoNone: "Nema doslovnih navoda.",
  // ED-73 (prototip features.js `bars`): Oblik rečenica odlomka s kursorom.
  oblik: "Oblik rečenica",
  shapeIntro: "Duljina svake rečenice u odlomku s kursorom.",
  shapeEmpty: "U odlomku nema rečenica.",
  shapeHint: "Izmjena kratkih i dugih rečenica čini tekst čitljivijim.",
  shapeList: "Rečenice odlomka po duljini",
  shapeBar: (index: number, words: number, long: boolean) =>
    `${index}. rečenica: ${words} ${words % 10 === 1 && words % 100 !== 11 ? "riječ" : "riječi"}${long ? ", duga (više od 40 riječi)" : ""}`,
} as const;

/** Croatian plural: one (1, 21…), few (2–4, 22–24…), many. */
export function plural(n: number, one: string, few: string, many: string): string {
  const d = n % 10, h = n % 100;
  if (d === 1 && h !== 11) return one;
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return few;
  return many;
}

/** A number with a space between thousands, as the prototype writes it. */
export const thousands = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

// ED-CIJELI D78: the entry of the "Izjava o AI-ju" dialog in the Mentor tab (prototype app.js "Izjava o alatima").
export const declarationEntryHr = {
  title: "Izjava o AI-ju",
  hint: "Navedi koje si alate koristio/la i za što. Izjava se sprema na poslužitelju i ide uz predaju.",
  submitted: "Rad je predan; izjava se više ne mijenja.",
};

// ED-CIJELI plan step 7: counters of the scope and its standing against the assignment's range.
export const countersHr = {
  title: "Brojači",
  words: "Riječi",
  characters: "Znakovi",
  citations: "Navodi",
  range: (range: string) => `Zadani opseg: ${range}.`,
  under: (n: number) => `Do donje granice nedostaje ${n} ${plural(n, "riječ", "riječi", "riječi")}.`,
  within: "Rad je unutar zadanog opsega.",
  over: (n: number) => `Gornja granica je prekoračena za ${n} riječi.`,
  rangeScope: "Opseg se mjeri na cijelom radu.",
};

// STUD-5: the package's "Provjera" panel at the top of the first screen of Pregled (no middle dots; commas instead).
export const provjeraHr = {
  title: "Provjera",
  rules: "Pravila profila",
  /** The heading while something is open. */
  left: (n: number) => `Još ${n} ${plural(n, "stvar", "stvari", "stvari")} prije predaje`,
  nothingOpen: "Nema otvorenih upozorenja",
  cardText: "Usporedba s odabranim profilom i uputama zadatka.",
  facultyRules: "Pravila fakulteta",
  facultyRulesOk: "Nema odstupanja od pravila zadatka.",
  facultyRulesOff: (n: number) => `${n} ${plural(n, "odstupanje", "odstupanja", "odstupanja")} od pravila zadatka`,
  chapters: "Poglavlja",
  chaptersNone: "Rad još nema poglavlja.",
  chaptersOk: "Sva poglavlja imaju tekst.",
  chaptersEmpty: (names: string, n: number) => `Bez teksta: ${names}${n > 4 ? ` i još ${n - 4}` : ""}`,
  range: "Opseg",
  rangeWords: (shown: string, n: number) => `${shown} ${plural(n, "riječ", "riječi", "riječi")}`,
  sources: "Izvori",
  sourcesNone: "Rad još nema navoda iz izvora.",
  sourcesCited: (shown: string, n: number) => `${shown} ${plural(n, "navod", "navoda", "navoda")} u radu`,
  holes: "Mjesta za dopunu",
  holesNone: "Nema oznake za dopunu.",
  holesSome: (n: number) => `${n} ${plural(n, "mjesto čeka", "mjesta čekaju", "mjesta čeka")} dopunu, idi na sljedeće`,
  mentor: "Mentor",
  mentorText: "Teme i povratne informacije mentora.",
  page: "Oblik stranice",
  pageText: "Postavke izvoza prema profilu.",
  note: "Orijentacijska provjera. Bez ocjene sadržaja ili autorstva.",
  rehearsal: "Proba predaje",
} as const;
