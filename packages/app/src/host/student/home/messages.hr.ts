// WEB-2102 (E-2 Početna): the text of the student's home, as in the prototype
// (Ductura_student.html, `pocetna`) and INVENTAR-student §E-2.
import { coursesText } from "../courses/messages.hr";

export const homeText = {
  // DIZ-ZADACI-SREDINA (Daniel 13. 12., DAN-1623): one title with today's date under it.
  heading: "Moji zadaci",
  lede: "Zadaci na kolegijima.",
  nextHeading: "Sljedeći rok",
  // DIZ-ZADACI-SREDINA (DAN-1623): the state in the tag of the next deadline, short.
  leadState: { rad: "U izradi", zadatak: "Nije započet", obavijest: "Obavijest", unknown: "Stanje nepoznato" },
  resume: "Nastavi",
  receipt: "Potvrda",
  continueHeading: "Nastavak rada",
  continueMeta: "Rad je započet, nije predan",
  notStarted: "Rad još nije započet",
  // DIZ-ZADACI-STATUS: the work-state read did not answer, so the row says so instead of guessing.
  stateUnknown: "Stanje rada trenutno nije poznato",
  openWork: "Otvori rad",
  openTask: "Otvori zadatak",
  readNotice: "Pročitaj obavijest",
  tasksHeading: "Popis zadataka",
  orderLabel: "Poredak",
  orders: { rok: "Po roku", kolegij: "Po kolegiju" },
  sections: { prosao: "Rok prošao", uskoro: "Uskoro", kasnije: "Kasnije", predano: "Predano" },
  // VIZ-MOJI-ZADACI: the glass list (search, filter, grouping), over what student.assignments.get gives.
  desk: {
    search: "Traži zadatke",
    searchClear: "Očisti pretragu",
    taskForms: ["zadatak", "zadatka", "zadataka"] as readonly [string, string, string],
    filterLabel: "Prikaz zadataka",
    filterAll: "Sve",
    filterWeek: "Idućih 7 dana",
    filterLate: "Rok prošao",
    filterSubmitted: "Predano",
    empty: "Nema zadataka za ovaj prikaz.",
    showAll: "Prikaži sve",
    listLabel: "Popis zadataka",
    // Daniel 4. 12. (1): one sentence above the cards on what the week holds.
    deadlineForms: ["rok", "roka", "rokova"] as readonly [string, string, string],
    summaryWeek: "Ovaj tjedan imate {n}. Najbliži je {when}.",
    summaryNone: "Ovaj tjedan nemate rokova.",
    summaryNext: "Sljedeći rok je {when}.",
    summaryLate: "Za {n} rok je već prošao.",
    // DIZ-ZADACI-STATUS: above the list while the work states are not known.
    unknownNotice: "Stanje radova trenutno nije učitano. Rokovi su točni, a predane i zakašnjele radove prikazat ćemo kad se stanje učita.",
    // Daniel 4. 12. (5): everything handed in, the tick drawn once.
    allDone: "Sve je predano.",
    // Daniel 5. 12.: a guide that lights the places of the rail, opened only on the first visit.
    introLabel: "Kako se snaći",
    introStep: "Korak {n} od {total}",
    introSteps: [
      { title: "Ovdje su Vaši zadaci", body: "Moji zadaci skupljaju zadatke svih kolegija, poredane po roku. Gumb desno na kartici otvara rad ili ga nastavlja." },
      { title: "Moji kolegiji", body: "Popis kolegija koje pohađate. Novi kolegij upisujete kodom koji Vam da nastavnik." },
      { title: "Moji radovi", body: "Svi Vaši radovi na jednom mjestu, i oni već predani, s potvrdom predaje." },
      { title: "Radni prostor", body: "Ovdje pišete. Rad se sprema sam dok pišete, a predajete ga kad je gotov." },
      { title: "Obavijesti", body: "Zvono u bočnoj traci javlja novosti i podsjeća dan prije roka." },
      { title: "Ostalo", body: "Pod „Ostalo” su upitnici, kalendar rokova i ostali alati kolegija." },
    ],
    introBack: "Natrag",
    introNext: "Dalje",
    introSkip: "Preskoči",
    introDone: "Završi",
  },
  coursesWithoutTask: "Kolegiji bez zadatka",
  due: "Rok: {due}",
  submitted: "Predano",
  noticeFirst: "Prvo pročitajte obavijest",
  extendedDue: "Produljeni rok: {due}",
  codeLabel: "Kod kolegija",
  codePlaceholder: "KOD-KOLEGIJA",
  codeSubmit: "Upiši",
  courseLabel: "Kolegij",
  noTask: "U ovom kolegiju zasad nema zadatka.",
  loading: "Učitavanje",
  errorHeading: "Prikaz trenutačno nije dostupan.",
  errorBody: "Podatke nije bilo moguće učitati. To ne znači da nema kolegija ili radova.",
  retry: "Pokušaj ponovno",
  emptyHeading: "Još nemate kolegija.",
  emptyBody: "Ovdje će se prikazati Vaši kolegiji i njihovi zadaci.",
  emptyCode: "Imate kod kolegija?",
  emptyNext: "Što slijedi nakon upisa?",
  steps: [
    { title: "Odaberite zadatak", body: "U svakom kolegiju nastavnik Vam dodjeljuje zadatke." },
    { title: "Pročitajte upute", body: "Svaki zadatak dolazi s jasnim uputama i očekivanjima." },
    { title: "Otvorite rad", body: "Nakon što ste spremni, započinjete pisanje u uređivaču." },
  ],
  // PAR2-A3: an expired sign-in reads the same on E-2 as on E-3 and E-4.
  signedOut: coursesText.signedOut,
  signIn: coursesText.signIn,
  // PAR2-A3: one map of work types for the task row.
  workTypes: coursesText.workTypes,
  taskFallback: "Zadatak",
  // NF-1 P-14 (E-2f, R-49): the deadlines as a calendar file made in the browser.
  icsButton: "Dodaj rokove u kalendar",
  icsNote: "Datoteka (.ics) nastaje u Vašem pregledniku i ne šalje se poslužitelju. Sadrži samo naslov zadatka, kolegij i rok. Ako se rok promijeni, kalendar se ne ažurira sam.",
  icsAllSubmitted: "Nema rokova za izvoz: svi zadaci su predani.",
  icsDone: "Datoteka rokova je preuzeta ({n}).",
  icsNone: "Nema rokova za izvoz.",
  icsFailed: "Datoteku rokova nije moguće napraviti u ovom pregledniku.",
  openFor: "{action}: {title}",
  // By course, what of the course is submitted, beside its heading.
  submittedOf: "{n} od {total} predano",
  // One deadline badge: the near-ness once, with the short Zagreb date and time in brackets.
  deadlineBadge: "{when} ({date})",
  deadlinePassedShort: "Rok je prošao ({date})",
  // Daniel 4. 12. (7): the time left under the bar; under a day it counts the hours and minutes.
  timeLeft: "Još {n}",
  timeLeftHours: "Još {h} h {m} min",
  dayForms: ["dan", "dana", "dana"] as readonly [string, string, string],
  // Daniel 6. 12.: the deadline as a calendar leaf on the card, the day over the short month.
  monthsShort: ["sij", "velj", "ožu", "tra", "svi", "lip", "srp", "kol", "ruj", "lis", "stu", "pro"] as readonly string[],
  // Daniel 4. 12. (9): the card opens in place on the task's instructions, read once when first opened.
  details: "Upute",
  detailsFor: "Upute zadatka: {title}",
  detailsLoading: "Učitavanje uputa",
  detailsNone: "Nastavnik nije upisao upute.",
  detailsUnavailable: "Upute trenutačno nisu dostupne.",
  wordsRange: "Opseg: {min} do {max} riječi",
  wordsMin: "Opseg: najmanje {min} riječi",
  wordsMax: "Opseg: najviše {max} riječi",
} as const;
