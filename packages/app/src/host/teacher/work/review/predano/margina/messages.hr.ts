// P1 (margina): interface texts of what opens from a paragraph, as in the package (dist/predaja/reader.js) and
// without its prototype wording: no "na ovom uređaju", no "u ovom primjeru", no "·" as a separator. The student is
// not named by gender; the questions go "autoru rada". A private note never reaches the student.
import type { NoteType } from "./model";

export const marginaMessages = {
  noteTypes: { personal: "Privatna bilješka", question: "Pitanje za obranu", feedback: "Osvrt uz tekst" } satisfies Record<NoteType, string>,
  /** The short names of the selection menu. */
  floatNames: { personal: "Bilješka", feedback: "Osvrt", question: "Pitanje" } satisfies Record<NoteType, string>,
  floatLabel: "Radnje za odabrani tekst",
  paragraphName: (chapter: string, position: number): string => `${chapter}, odlomak ${position}`,

  pinAdd: (name: string): string => `Dodaj bilješku, ${name}`,
  pinOpen: (name: string): string => `Bilješke i komentari, ${name}`,
  pinCount: (count: number): string => `${count}`,

  fieldLabel: { personal: "Samo za mene", question: "Pitanje autoru rada", feedback: "Povratna informacija" } satisfies Record<NoteType, string>,
  fieldHint: {
    personal: "Ostaje u vašim bilješkama i ne ulazi u studentski prikaz.",
    question: "Ulazi u nacrt završnog osvrta. Student ga vidi tek kad zaključite pregled.",
    feedback: "Ulazi u nacrt završnog osvrta. Student ga vidi tek kad zaključite pregled.",
  } satisfies Record<NoteType, string>,
  placeholder: "Upišite tekst…",
  versionCaption: (name: string, version: number): string => `${name}, V${version}`,

  addTitle: "Dodaj uz tekst",
  editTitle: "Uredi bilješku",
  atTitle: (name: string): string => `${name}, uz tekst`,
  pickTitle: "Odaberi odlomak",
  pickEmpty: "Rad nema odlomaka za bilješku.",
  cancel: "Odustani",
  save: "Spremi bilješku",
  saving: "Spremam…",
  close: "Zatvori",
  inWork: "U radu",
  addNote: "Dodaj bilješku",
  editNote: "Uredi bilješku",
  deleteNote: "Izbriši bilješku",
  conversation: "Razgovor",
  resolved: "Riješeno",
  open: "Otvoreno",
  teacher: "Nastavnik",
  student: "Student",
  tooLong: (max: number): string => `Bilješka može imati najviše ${max} znakova.`,

  eraseTitle: "Izbrisati bilješku?",
  eraseBody: "Odabrana bilješka uklonit će se iz pregleda. Predana verzija i prethodno potvrđeni osvrt ostaju sačuvani.",
  eraseNow: "Izbriši",

  needSelection: "Prvo odaberite tekst u predanoj verziji.",
  notAvailable: "Odabrani dio nije dostupan u ovoj verziji.",
  savedPersonal: "Privatna bilješka je spremljena.",
  savedDraft: "Dodano u nacrt završnog osvrta.",
  deleted: "Bilješka je izbrisana.",
  saveFailed: "Bilješka nije spremljena. Tekst je ostao u prozoru, pokušajte ponovno.",
  deleteFailed: "Bilješka nije izbrisana. Pokušajte ponovno.",

  // The side panels the shell asks for (slot "sidePanels").
  filterOpen: (count: number): string => `Otvoreni, ${count}`,
  filterAll: (count: number): string => `Svi, ${count}`,
  noComments: "Nema otvorenih komentara za ovu verziju.",
  newNote: "Dodaj bilješku",
  noNotes: "Označite rečenicu u radu ili odaberite odlomak. Uz njega možete spremiti privatnu bilješku, osvrt ili pitanje za obranu.",
} as const;
