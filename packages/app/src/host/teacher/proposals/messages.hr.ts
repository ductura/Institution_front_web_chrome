/** N-08 panel of the teacher's text suggestions (WEB-2152); the card texts live in editorSuggestionsHr. */
export const teacherProposalsMessages = {
  title: "Prijedlozi izmjene",
  loading: "Učitavanje prijedloga…",
  empty: "Nema prijedloga izmjene.",
  unavailable: "Prijedlozi trenutačno nisu dostupni.",
  forbidden: "Ovaj račun ne vidi prijedloge uz ovaj rad.",
  signedOut: "Prijava je istekla. Prijavite se ponovno.",
  refresh: "Osvježi prijedloge",
  acceptedLabel: "prihvaćen prijedlog mentora",
  acceptedSummary: (accepted: number, all: number): string => `Student je prihvatio prijedlog izmjene: ${accepted} od ${all}.`,
  proposalMark: "prijedlog",
} as const;
