// WEB-2129 (par-e-oznake): text of the in-text marks, the gutter and the legend,
// as in the prototype and INVENTAR-editor §2.6 text2 (Croatian).
import { citationMessagesHr } from "@/components/editor/citations/messages.hr";
import { pluralHr } from "@/lib/i18n/hr";

export const marksHr = {
  levelNames: { 0: "navod", 1: "za provjeru", 2: "od mentora", 3: "savjet", 4: "odakle je tekst" },
  kinds: {
    hole: "Za provjeru",
    plain: "Navod upisan kao tekst",
    cmt: "Komentar",
    cite: "Navod",
    need: "Zatražena potvrda",
    claim: "Tvrdnja traži izvor",
    long: "Duga rečenica",
  },
  here: "Na ovom mjestu",
  // ED-38: the line in the "Uz tekst" alert row (prune.js `ctxAlerts`, the student's wording).
  needAlert: (n: number) => `Mentor traži potvrdu uz ${n} ${pluralHr(n, "navod", "navoda", "navoda")}`,
  // ED-45 (P2-17, dio 3): the ghost text of an empty paragraph (prototype app.js `ghostText`).
  ghost: {
    start: "Počnite pisati. Upišite @ za navod ili / za naredbe.",
    intro: "Uvod: predmet i problem rada → cilj i istraživačko pitanje → izvori i metoda → kratak pregled poglavlja",
    conclusion: "Zaključak: odgovor na pitanje iz uvoda → glavni nalazi → ograničenja rada → što ostaje otvoreno",
    chapter: (title: string) => `Pitanja za početak (nestaju kad počnete pisati):\n– Što čitatelj mora znati na kraju poglavlja „${title}”?\n– Koji izvor ovdje najviše koristite i zašto?\n– Tvrdnja → dokaz s navodom (@) → objašnjenje → veza sa sljedećim odlomkom`,
    chapterLine: "Što čitatelj mora znati na kraju poglavlja?",
  },
  open: "otvori",
  close: "Zatvori",
  gutter: "Rub lista s oznakama",
  // ED-126 (prototype text2.js t2Pg).
  gutterToggle: "Rub lista s oznakama",
  pages: {
    toggle: "Procjena stranica u rubu",
    title: "Brojevi stranica su procjena prema broju riječi. Točan broj daje Word pri izvozu.",
    mark: (page: number) => `≈ str. ${page}`,
  },
  legend: {
    open: "Što znače oznake",
    title: "Što znače oznake u tekstu",
    intro: "Klik na označeni tekst pokaže objašnjenje. Kad se na istom mjestu nađe više oznaka, Ductura ponudi popis.",
    groups: [
      { name: "Prije predaje provjerite", rows: [
        { sample: "[?]", kind: "Za provjeru", text: "Mjesto koje ste ostavili za poslije.", who: "Vi i mentor" },
        { sample: "(Autor, 2020)", kind: "Navod upisan kao tekst", text: "Nije povezan s izvorom u Vašem popisu.", who: "Vi i mentor" },
      ] },
      { name: "Od mentora", rows: [
        { sample: "komentar", kind: "Komentar", text: "Primjedba ili pitanje uz ovaj dio teksta.", who: "Vi i mentor" },
        { sample: "navod", kind: "Zatražena potvrda", text: "Mentor traži da uz navod priložite potvrdu iz izvora.", who: "Vi i mentor" },
      ] },
      { name: "Savjet", rows: [
        { sample: "tvrdnja", kind: "Tvrdnja traži izvor", text: "Pojam, kratica, duga rečenica, tvrdnja bez izvora i slično. Ne priječe predaju i možete ih isključiti.", who: "Samo Vi" },
      ] },
    ],
    who: "Tko vidi",
  },
  explain: {
    // ED-CIJELI: text2.js holePop (v0.20 overrides app.js:720).
    hole: "Ostavili ste ovo mjesto za poslije. Oznaka ne zaustavlja predaju.",
    plain: "Navod je upisan kao tekst i nije povezan s izvorom u Vašem popisu.",
    cmt: "Primjedba ili pitanje uz ovaj dio teksta. Odgovorite u kartici Komentari.",
    need: "Mentor traži da uz navod priložite potvrdu iz izvora.",
    cite: "Navod povezan s izvorom.",
    claim: "Svaka tvrdnja koja nije opće poznata ima navod izvora iz kojeg je preuzeta.",
    long: "Rečenica dulja od 40 riječi dijeli se na dvije kako bi tvrdnja ostala jasna.",
  },
  // ED-45 (P2-17): what the popover of one mark offers (INVENTAR §2.6: holeNext, "Provjereno, ukloni").
  actions: {
    citeStale: "Rad se promijenio. Unos je sačuvan u ovom prozoru. Prije izmjene ponovno otvorite navod.",
    citeRefused: "Izmjena navoda nije prihvaćena. Pokušajte ponovno.",
    next: "Sljedeće mjesto ›",
    nextSource: "Sljedeći navod bez izvora ›",
    checked: "Provjereno, ukloni oznaku",
    link: "Poveži u Literaturi",
    // ED-104 (prototype text2.js holePop): a mark that asks for a source ([izvor], [citat], [stranica]).
    sourceTitle: "Ovdje nedostaje izvor",
    sourceIntro: "Odaberite izvor i oznaka postaje navod. Kursor ostaje na istom mjestu.",
    allSources: (n: number) => `Svi izvori (${n})`,
    newSource: "Dodaj novi izvor…",
    askSource: "Zapravo treba izvor",
    // ED-132 (prototype text2.js t2Bib, t2Cont): a citation linked to a source.
    citeTitle: "Navod je povezan s izvorom",
    citeEntry: "Ovako će izvor stajati u popisu literature na kraju rada. Stranicu dodajete upisom :31 odmah iza navoda.",
    showSource: "Otvori Literaturu",
    // Prototype app.js 716 (citePage, citeDel): the page of the citation and taking the citation out.
    page: "Stranica",
    pageHint: "npr. 14 ili 14-16",
    pageSave: "Spremi",
    pageInvalid: "Stranica nije valjana. Upišite npr. 14 ili 14-16.",
    removeCite: "Ukloni navod",
    // ED-POB-96: another source for the same citation.
    // IDE-R4: citations one after another.
    run: (n: number) => `Navodi zaredom (${n})`,
    runJoin: "Spoji u jednu zagradu",
    runByName: "Složi abecedno",
    runByYear: "Složi po godini",
    changeSource: "Promijeni izvor",
    changeSourcePage: "Upisana stranica ostaje. Provjerite vrijedi li i za novi izvor.",
    goOn: "Nastavi pisati",
    // ED-CIJELI (prototype sources2.js "Citirano prema"): the secondary source of a citation.
    viaMore: "Potvrda iz izvora i citirano prema",
    via: "Citirano prema (ako izvornik niste čitali)",
    viaHint: "npr. Bell, 1973",
    viaSave: "Spremi",
    viaNote: (inner: string) => `U tekstu: (Bell, 1973, cit. prema ${inner}). ${citationMessagesHr.viaNote}`,
    viaInvalid: "Upišite do 200 znakova bez kontrolnih znakova.",
    viaRead: (via: string) => `Sekundarni navod: izvornik je ${via}. ${citationMessagesHr.viaNote}`,
    // ED-CIJELI (prototype text2.js plainPop): a citation typed as text offers the matching source of the list.
    holeTitle: "Za provjeru",
    plainTitle: "Navod nije povezan s izvorom",
    plainIntro: (text: string) => `${text} je upisan kao običan tekst, pa ga nema u popisu literature i ne mijenja se sa stilom citiranja.`,
    plainMatch: "Izvor iz Vašeg popisa koji odgovara",
    plainNoMatch: "U Vašem popisu nema izvora s tim autorom i godinom.",
    plainOthers: (n: number) => `Drugi izvor iz popisa (${n})`,
    // ED-CIJELI: the note beside a mark ("Što treba provjeriti", "Gdje") has no place to be kept on the server yet.
    holeNoteUnavailable: "Bilješka uz mjesto još nije dostupna.",
    // ED-CIJELI (r.525, prototype text2.js holePop): the note beside a "Za provjeru" mark, kept on this device.
    recentSources: "Zadnje korišteni",
    chapterSources: "Već navedeni u ovom poglavlju",
    noteWhat: "Što treba provjeriti",
    noteWhatHint: "npr. broj sati iz kurikuluma za 2. razred",
    noteWhere: "Gdje (poveznica ili naziv dokumenta)",
    noteWhereHint: "npr. https://… ili Kurikulum, str. 12",
    noteSave: "Spremi bilješku",
    noteSaved: "Bilješka je zapisana na ovom uređaju, uz ovo mjesto.",
    noteOpen: "Otvori poveznicu",
  },
  // INVENTAR §2.6 text2 "Privatna bilješka" and level 4 marks are not drawn here: no API for private notes (Q-6),
  // origin marks wait on C-13. Level 3 (advice) is drawn by HintsHost and listed in "Na ovom mjestu".
  unavailable: {
    note: "Privatne bilješke nisu dostupne dok poslužitelj ne podrži bilješke uz tekst.",
  },
} as const;
