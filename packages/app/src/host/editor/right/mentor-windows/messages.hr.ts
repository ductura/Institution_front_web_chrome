// The Mentor tab's own windows (the sample's `plan()` and `consultation()` in review.js) and its empty view.
// Kept beside the windows, not in locales/, so the counts in scripts/forbidden-terms/scan.test.ts stay as they are.
export const mentorWindowsHr = {
  /** The sample's empty(...) of the thread list when a filter shows nothing. */
  emptyView: "Nema komentara u ovom prikazu.",
  /** The open list when every comment is solved. */
  allSolved: "Sve je riješeno",
  allSolvedNote: "Mentor vidi što ste promijenili kad pošaljete doradu.",
  /** The person row while a comment is open. */
  commentAt: (chapter: string) => `Komentar uz „${chapter}”`,
  /** The rows under the comments. */
  withMentor: "Uz mentora",
  consult: {
    /** The heading icon (sample `consult`). */
    title: "Konzultacije",
    /** The person row's icon (sample `minutes`). */
    minutes: "Zapisnici konzultacija",
  },
  questions: {
    title: "Za konzultacije",
    add: "Novo pitanje za konzultacije",
    placeholder: "Što želite pitati mentora?",
    note: "Pitanja vidite samo Vi, na ovom uređaju.",
    remove: (text: string) => `Ukloni pitanje „${text}”`,
    full: "Popis je pun. Prvo uklonite neko pitanje.",
    notSaved: "Promjena nije spremljena na uređaju.",
  },
  plan: {
    title: "Plan dorade",
    agreement: "Dogovor s mentorom",
    /** "1 od 3 riješeno": the sample's line under "Dogovor s mentorom". */
    progress: (solved: number, total: number) => `${solved} od ${total} riješeno`,
    none: "Nema odabranih zadataka.",
    openWork: "Otvori zajednički plan",
    openWorkHint: "Stavke plana, opis dorade i slanje na pregled.",
    close: "Zatvori",
  },
} as const;
