// P2: texts of the final review, "Pregledaj kao student", "Zaključi pregled" and "Prikaz studenta" (package
// `dist/predaja/reader.js`). The review is closed apart from the grade: the grade is kept in Merlin and Studomat.
// No middle-dot separators and no marker word for sample data, by the owner's rule.
export const osvrtMessages = {
  // The top-bar button and the side button.
  reviewButton: "Završni osvrt",
  reviewDone: "Pregled završen",
  studentView: "Prikaz studenta",

  // "Završni osvrt".
  reviewTitle: "Završni osvrt",
  badgeLine: (student: string, version: number): string => `${student}, V${version}`,
  readLine: (read: number, all: number): string => `Pročitana poglavlja: ${read} od ${all}`,
  messageLabel: "Poruka studentu",
  messagePlaceholder: "Što želiš istaknuti nakon čitanja rada?",
  autoSaved: "Nacrt je na poslužitelju.",
  autoSaving: "Spremam nacrt…",
  autoUnsaved: "Nacrt nije na poslužitelju. Ostaje samo u ovoj kartici.",
  autoDone: "Pregled je zaključen.",
  withText: (n: number): string => `Uz tekst: ${n}`,
  add: "Dodaj",
  privateLine: (n: number): string => `Privatne bilješke (${n}) ostaju izvan osvrta.`,
  gradeLine: "Ocjenu upisujete u Merlin i Studomat; zaključivanje pregleda nije ocjena.",
  backToWork: "Natrag na rad",
  checkAsStudent: "Pregledaj kao student",

  // Notes inside the review.
  noteTypes: { personal: "Privatna bilješka", question: "Pitanje za obranu", feedback: "Osvrt uz tekst" },
  editNote: "Uredi bilješku",
  inWork: "U radu",

  // "Provjera osvrta" (draft) and "Prikaz studenta" (confirmed).
  checkTitle: "Provjera osvrta",
  previewTitle: "Prikaz studenta",
  draftEyebrow: "Nacrt za studenta",
  versionEyebrow: (version: number): string => `Predana verzija ${version}`,
  studentLine: (student: string, version: number): string => `${student}, V${version}`,
  draftNote: "Ovako će student vidjeti osvrt. Dok pregled ne zaključiš, student ga ne vidi.",
  confirmedNote: "Student vidi isti zaključani tekst, podatke o predaji i dosadašnje razgovore.",
  letterHeading: (teacher: string): string => `Završni osvrt, ${teacher}`,
  emptyDraft: "Dodaj poruku, osvrt uz tekst ili pitanje za obranu.",
  emptyConfirmed: "Završni osvrt još nije dostupan studentu.",
  readAsStudent: "Pročitaj kao student",
  edit: "Uredi",
  finish: "Zaključi pregled",
  finishWorking: "Zaključujem…",
  update: "Ažuriraj osvrt",
  closeDone: "Gotovo",
  close: "Zatvori",
  download: "Preuzmi osvrt",
  publishMissing: "Zaključivanje pregleda još nije dostupno: poslužitelj za to još nema rutu.",

  // "Pregled zaključen".
  doneTitle: "Pregled zaključen",
  doneBadge: "Osvrt za studenta",
  doneBadgeNote: "Dostupan studentu u njegovu prikazu rada.",
  doneBody: "Predani rad ostaje zaključan. Ocjena se ne mijenja ovim korakom.",
  openDefense: "Otvori obranu uživo",
  seeStudentView: "Pogledaj prikaz studenta",

  // Failures and conflict.
  failed: "Pregled nije zaključen. Pokušaj ponovno; nacrt je sačuvan.",
  signedOut: "Sesija je istekla. Prijavi se ponovno; nacrt je sačuvan.",
  conflictTitle: "Pregled je promijenjen drugdje",
  conflictBody: "Prethodno potvrđeni osvrt ostaje neizmijenjen. Sačuvaj svoj tekst prije ponovnog ulaska u rad.",
  conflictDraft: "Nacrt",

  // "Pročitaj kao student": the work as the student reads it.
  studentCopyTitle: "Predani rad, prikaz studenta",
  studentCopyBack: "Prikaz osvrta",
} as const;
