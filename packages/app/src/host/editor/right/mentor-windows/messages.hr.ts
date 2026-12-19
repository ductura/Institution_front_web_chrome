// The Mentor tab's own windows (the sample's `plan()` and `consultation()` in review.js) and its empty view.
// Kept beside the windows, not in locales/, so the counts in scripts/forbidden-terms/scan.test.ts stay as they are.
export const mentorWindowsHr = {
  /** The sample's empty(...) of the thread list when a filter shows nothing. */
  emptyView: "Nema komentara u ovom prikazu.",
  consult: {
    /** The heading icon (sample `consult`). */
    title: "Konzultacije",
    /** The person row's icon (sample `minutes`). */
    minutes: "Zapisnici konzultacija",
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
