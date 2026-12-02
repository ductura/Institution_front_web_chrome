// WEB-2102 (E-2 Početna): the text of the student's home, as in the prototype
// (Ductura_student.html, `pocetna`) and INVENTAR-student §E-2.
import { coursesText } from "../courses/messages.hr";

export const homeAssignmentsHr = {
  opensAt: "Otvaranje: {date}",
  not_started: "Nije započeto",
  in_progress: "U tijeku",
  returned: "Vraćeno na doradu",
} as const;

export const homeText = {
  heading: "Vaš studentski",
  headingEm: "prostor",
  lede: "Zadaci na kolegijima.",
  continueHeading: "Nastavak rada",
  continueMeta: "Rad je započet, nije predan",
  openWork: "Otvori rad",
  openTask: "Otvori zadatak",
  readNotice: "Pročitaj upute",
  tasksHeading: "Moji zadaci",
  orderLabel: "Poredak",
  orders: { rok: "Po roku", kolegij: "Po kolegiju" },
  sections: { uskoro: "Uskoro", kasnije: "Kasnije", predano: "Predano" },
  // VIZ-MOJI-ZADACI: the glass list (search, filter, grouping), over what student.assignments.get gives.
  desk: {
    search: "Traži zadatke",
    searchClear: "Očisti pretragu",
    taskForms: ["zadatak", "zadatka", "zadataka"] as readonly [string, string, string],
    filterLabel: "Prikaz zadataka",
    filterAll: "Sve",
    filterWeek: "Ovaj tjedan",
    filterSubmitted: "Predano",
    empty: "Nema zadataka za ovaj prikaz.",
    listLabel: "Popis zadataka",
  },
  coursesWithoutTask: "Kolegiji bez zadatka",
  due: "Rok: {due}",
  submitted: "Predano",
  noticeFirst: "Prvo pročitajte obavijest",
  extendedDue: "Produljeni rok: {due}",
  codeHeading: "Imate kod novog kolegija?",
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
} as const;
