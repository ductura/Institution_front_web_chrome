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
  checkVersion: (revision: number) => `Provjeri ugradnju prijedloga u verziju ${revision}`,
  checking: "Provjeravam ugradnju prijedloga…",
  checkUnavailable: "Provjera ugradnje nije dostupna.",
  noBinding: "Za ovu verziju nema zasebne potvrde ugradnje prijedloga.",
  confirmed: (number: number, revision: number, deletion: boolean) =>
    `U verziji ${revision} potvrđeno je ${deletion ? "brisanje" : "unošenje teksta"} iz prijedloga ${number}.`,
  limit: "Provjera obuhvaća zasebno zabilježene izmjene u toj verziji. Izostanak potvrde ne znači da prijedlog nije ugrađen.",
  proposalMark: "prijedlog",
} as const;
