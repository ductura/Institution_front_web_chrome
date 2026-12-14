/** Teacher comments panel, texts exactly as in the prototype (N-08, INVENTAR-nastavnik 3.7). */
export const teacherCommentsMessages = {
  title: "Komentari i prijedlozi",
  filters: { open: "Otvoreni", resolved: "Riješeni", all: "Svi" },
  filterLabel: "Stanje komentara",
  noMatch: "Nema komentara u ovom prikazu.",
  previous: "Prethodni komentar",
  next: "Sljedeći komentar",
  position: (index: number, total: number) => `${index} od ${total}`,
  comment: "Komentar",
  addToPlan: "Uvrsti u plan dorade",
  removeFromPlan: "Ukloni iz plana dorade",
  wholeWork: "Cijeli rad",
  history: "Podaci o komentaru",
  resolveShort: "Riješi",
  note: "Tekst rada je samo za čitanje. Izmjene u tekstu idu kao prijedlozi (zadano). Isti komentar vidi i student.",
  empty: "Još nema komentara.",
  stale: "Osvježavanje komentara nije uspjelo. Prikazani su posljednji učitani komentari.",
  threadTitle: "Komentar uz „{quote}”",
  missingSelection: "Odabrani tekst više nije na istom mjestu. Prije slanja ponovno označite tekst u radu.",
  newTitle: "Novi komentar",
  newLabel: "Novi komentar",
  newPlaceholder: "Što bi trebalo pojasniti?",
  wholeLabel: "Komentar za studenta",
  chooseParagraph: "Veži uz odlomak",
  keepDraft: "Sačuvaj skicu",
  draftNotice: "Vrsta se sprema u banci. Skica ostaje do izlaska iz pregleda. Dodani komentar vidi i student.",
  close: "Zatvori",
  version: (n: number) => `Verzija ${n}`,
  newSubmit: "Dodaj komentar",
  newSubmitting: "Dodavanje…",
  cancel: "Odustani",
  hint: "Označite tekst u radu za komentar.",
  reply: "Odgovori",
  replying: "Slanje…",
  replyLabel: "Odgovor",
  replyPlaceholder: "Napiši odgovor…",
  resolve: "Označi kao riješeno",
  reopen: "Ponovno otvori",
  added: "Komentar je dodan. Isti komentar vidi i student.",
  own: "Vi",
  teacher: "Nastavnik",
  student: "Student",
  emptyBody: "Unesite tekst komentara.",
  /** ED-D-PRIJEDLOG (prototype app.js): the optional text that would replace the marked passage. */
  suggestion: {
    label: "Prijedlog izmjene (nije obvezno)",
    placeholder: "Tekst koji bi zamijenio označeno",
    /** The comment text when only the proposal was written (prototype `postComment`). */
    body: "Prijedlog izmjene.",
    accepted: "Prijedlog je prihvaćen.",
    rejected: "Prijedlog je odbijen.",
    errors: {
      invalid: "Prijedlog nije objavljen. Mora se razlikovati od označenog teksta i imati najviše 2000 znakova.",
      conflict: "Prijedlog nije objavljen. Tekst rada se u međuvremenu promijenio, rad je predan ili ima previše prijedloga.",
    },
  },
  /** INT-15: the revision a thread was written on; a thread without one names none. */
  revision: "uz verziju V{n}",
  /** ED-131: „Uz tekst” (prototype mentor3.js `m3Align`). */
  along: {
    button: "Uz tekst",
    /** The other choice of the switch (Daniel 4. 12.): every comment, the whole list. */
    all: "Svi",
    label: "Prikaz komentara",
    off: "Poravnaj komentare s mjestom u tekstu.",
    on: "Vide se komentari uz dio teksta koji je na zaslonu.",
    none: "Uz dio teksta na zaslonu nema komentara.",
    rest: "Ostalih komentara: {n}. Vide se kad dođete do njihova teksta.",
  },
} as const;

/** How long the confirmation stays on screen (prototype toast, 3200 ms). */
export const COMMENT_TOAST_MS = 3200;
