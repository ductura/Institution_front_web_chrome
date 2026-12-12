// Interface text of "Korištenje sustava" (PIL-KORISTENJE-WEB). Aggregates only: no names, no person, no judgment of
// a teacher or a student. A number not shown says so, never 0.
import type { StudentStep, TeacherStep, UsageRefusal, UsageRole } from "./contract";

const roles = {
  institution_admin: "Administrator ustanove",
  network_engineer: "Mrežni inženjer",
  mentor: "Mentor",
  teacher: "Nastavnik",
  student: "Student",
  none: "Bez uloge",
} satisfies Record<UsageRole, string>;

const studentSteps = {
  signed_in: "Prijava",
  opened_assignment: "Otvoren zadatak",
  writing: "Pisanje",
  submitted: "Predaja",
} satisfies Record<StudentStep, string>;

const teacherSteps = {
  submitted: "Predani radovi",
  reviewed: "Pregledani radovi",
  feedback: "Radovi s povratnom informacijom",
  graded: "Ocijenjeni radovi",
} satisfies Record<TeacherStep, string>;

export const usageMessages = {
  title: "Korištenje sustava",
  lead: "Zbirni prikaz korištenja Ducture u vašoj ustanovi za posljednjih 28 punih dana: koliko je osoba bilo aktivno po ulozi i koliko ih je došlo do pojedinog koraka u dva glavna toka.",
  denied: "Korištenje sustava vidi samo administrator ustanove.",
  sourceLabel: "Izvor",
  source: "zbirni podaci poslužitelja za vašu ustanovu (institution.usage-metrics)",
  asOfLabel: "Stanje na dan",
  roleLabel: "Vaša uloga u ovom prikazu",
  roleValue: "Administrator ustanove",
  periodLabel: "Razdoblje",
  period: (first: string, last: string) => `28 punih dana, od ${first} do ${last}`,
  rounding: "Brojevi su zaokruženi na višekratnike broja 5. Točni brojevi se ne prikazuju.",
  threshold: (minimum: number) => `Skupine manje od ${minimum} osoba poslužitelj ne šalje: takvi brojevi nisu prikazani i označeni su „nije prikazano”, a ne nulom. Iz neprikazanih brojeva se ne računaju postotci.`,
  hidden: "nije prikazano (manja skupina)",
  hiddenShort: "nije prikazano",
  roles,
  activeTitle: "Aktivne osobe po ulozi",
  chartLabels: { series: "Uloga", min: "Min.", max: "Maks.", average: "Prosj.", last: "Zadnja", none: "n/p", empty: "Nema vidljivih brojeva" },
  chartNote: "U sažetku svakog grafa „n/p” znači „nije prikazano” (manja skupina), a „Zadnja” je vrijednost zadnjeg dana (ako je taj dan neprikazan, piše „n/p”). Brojevi po danima su u tablici po danima.",
  dailyTable: "Aktivne osobe po danu i ulozi",
  day: "Dan",
  showDaily: "Tablica po danima",
  flowsTitle: "Glavni tokovi",
  flowsLead: "Za svaki korak: koliko je osoba do njega došlo i koliko ih je nakon njega stalo. Stajanje je mjesto zastoja u toku, a ne ocjena osobe.",
  studentFlow: "Tok studenta: od prijave do predaje",
  teacherFlow: "Tok obrade predanih radova",
  teacherFlowNote: "Ovo opisuje kretanje predanih radova kroz obradu. Nije ocjena nastavnika ni mjera njihova rada.",
  step: "Korak",
  reached: "Došlo do koraka",
  stoppedAfter: "Stalo nakon koraka",
  studentSteps,
  teacherSteps,
  barLabels: { item: "Korak", value: "Došlo do koraka", none: "nije prikazano", empty: "Nema vidljivih brojeva", show: "Prikaži podatke" },
  empty: "U posljednjih 28 dana nije bilo zabilježenog korištenja.",
  emptyHint: "Čim netko u ustanovi počne koristiti Ducturu, ovdje će se pojaviti zbirni brojevi.",
  allHidden: (minimum: number) => `Nijedan broj trenutačno nije prikazan jer su skupine manje od ${minimum} osoba.`,
  retry: "Pokušaj ponovno",
  readErrors: {
    signedOut: "Prijava nije valjana. Prijavite se ponovno.",
    denied: "Korištenje sustava vidi samo administrator ustanove.",
    unavailable: "Korištenje sustava trenutačno nije moguće učitati. Pokušajte ponovno.",
  } satisfies Record<UsageRefusal, string>,
} as const;
