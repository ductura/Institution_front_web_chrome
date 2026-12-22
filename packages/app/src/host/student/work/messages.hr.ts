// WEB-2105: the text of the workspace pages outside the editor (E-7 frame, /rad).
export const workText = {
  indexTitle: "Radni prostor",
  indexIntro: "Radovi koje ste započeli.",
  inProgress: "Radovi u tijeku",
  open: "Otvori rad",
  openFor: "Otvori rad: {title}",
  none: "Nemate rad u tijeku. Rad započnite na kartici zadatka.",
  toTasks: "Moji zadaci",
  due: "Rok",
  /** STE-NAS-1: the change in a work since the student left it, e.g. "Od zadnjeg puta: +420 riječi, 2 nova komentara". */
  sinceLast: "Od zadnjeg puta:",
  unavailable: "Prikaz trenutačno nije dostupan.",
  retry: "Pokušaj ponovno",
  /** E-7 `prazno`: the footer of a work not started yet. */
  newWork: "Novi rad, još ništa nije upisano",
  placeholder: "Počnite pisati…",
  /** E-7 `ucitavanje`, `greska`, `bez-mreze` and `predano`: the canvas notes and the bar's words. */
  loading: "Učitavanje…",
  // ED-01b: the alert of `greska` is the shared sentence of the cause (src/components/editor/open-failure.ts).
  errorStatus: "Greška pri otvaranju",
  offlineLead: "Bez mreže.",
  offlineBody: "Tekst se sprema na ovom uređaju. Slanje na poslužitelj nastavlja se kad se mreža vrati.",
  /** STU-BEZ-MREZE: the same note on the student's pages outside the editor, where nothing is being written. */
  offlinePageBody: "Prikazano je ono što je zadnje učitano. Promjene se mogu poslati kad se mreža vrati.",
  offlineNet: "Bez mreže",
  submittedLead: "Rad je predan {at}.",
  submittedBody: "Tekst je zaključan.",
  submittedStatus: "Predano {at}",
  /** E-7a (NF-3 PR-1): the banner's ways on, as in the prototype (R-70, R-55). */
  openReceipt: "Otvori potvrdu o predaji",
  withdraw: "Povuci predaju",
  /** S-07: "{course}, {kind}, rok {due}"; the work type is left out when the read does not give it. */
  courseLine: "{course}, {kind}, rok {due}",
  courseLineNoKind: "{course}, rok {due}",
  notStarted: "Rad još nije započet. Započnite ga da biste mogli pisati.",
  teamNotStarted: "Zajednički rad još nije započet. Započnite ga da biste mogli pisati.",
  teamNewWork: "Zajednički rad još nije započet",
  /** The team's state was not read, so nothing is claimed about the work. */
  teamUnknown: "Stanje tima trenutačno nije dostupno",
  teamUnknownNote: "Stanje tima trenutačno nije dostupno. Pokušajte ponovno ili započnite rad.",
  workNotStarted: "Rad još nije započet",
} as const;
