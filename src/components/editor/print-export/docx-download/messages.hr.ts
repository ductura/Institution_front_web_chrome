import { HIDDEN_TIME } from "../../../../client/hidden-time";
export const docxDownloadMessages = {
  button: "Preuzmi DOCX",
  loading: "Preuzimam DOCX…",
  noVersion: "Rad još nema verziju na poslužitelju.",
  versionLoading: "Dohvaćam verziju s poslužitelja…",
  versionUnavailable: "Verzija na poslužitelju trenutačno nije dostupna.",
  savedVersion: (date: string) => `Verzija na poslužitelju od ${date}`,
  savedVersionUntimed: `Verzija na poslužitelju, ${HIDDEN_TIME}`,
  fingerprint: (prefix: string) => `Otisak izvoza: ${prefix}…`,
  pdfSoon: "PDF — Uskoro",
  errors: {
    signedOut: "Prijava je istekla. Prijavite se ponovno pa preuzmite rad.",
    notFound: "Rad ili verzija na poslužitelju nisu dostupni.",
    invalidRequest: "Zahtjev za izvoz nije valjan.",
    unavailable: "Izvoz u Word trenutačno nije dostupan. Pokušajte kasnije.",
    downloadFailed: "Preuzimanje rada nije uspjelo. Pokušajte ponovno.",
  },
} as const;
