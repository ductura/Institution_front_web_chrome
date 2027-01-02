// LIT-PROVJERA-POSTOJANJA-LOGIKA: the words for the state of a source, the same for the student and the teacher. Each
// says what the catalogues hold for the source, never what that means for the work; "not found" asks for a check by hand.
// The server asks Crossref, and OpenAlex for what Crossref does not have (SRV server/source-lookup/README.md), so no
// text names one of them as the place of a hit.
import type { ReferenceState, stateCounts } from "./model";

const RETRACTION = {
  retracted: "Rad je povučen.",
  partial: "Dio rada je povučen.",
  concern: "Izdavač je uz rad objavio izraz zabrinutosti.",
} as const;

export const existenceHr = {
  title: "Provjera izvora u katalozima",
  small: "Crossref i OpenAlex",
  sends: "Crossrefu se šalju DOI ako ga izvor ima, naslov, autori, godina i časopis ili knjiga svakog izvora, a OpenAlexu samo naslov. Tekst rada i osobni podaci ne šalju se.",
  note: "Ako izvor nije pronađen, to ne znači da ne postoji. Katalozi nemaju mnoge knjige ni domaće radove, pa takav izvor provjerite sami.",
  run: "Provjeri izvore",
  again: "Provjeri ponovno",
  resume: "Nastavi provjeru",
  cache: "Ponovna provjera šalje nove upite poslužitelju. Poslužitelj može do sat vremena koristiti odgovore iz predmemorije pa najnovije promjene u katalozima možda još nisu vidljive.",
  stop: "Prekini",
  checking: "Provjeravam izvore. Traje otprilike sekundu po izvoru.",
  signedOut: "Prijava je istekla. Prijavite se ponovno.",
  list: "Izvori i što katalozi imaju o njima",
  state: (state: ReferenceState): string => {
    switch (state.kind) {
      case "found": return "Pronađen u katalogu";
      case "weak": return "Pronađen je sličan zapis, usporedite podatke";
      case "notFound": return "Nije pronađen, provjerite sami";
      case "notIndexed": return "Domaći izvor koji katalozi obično nemaju, potražite ga u Hrčku ili Dabru";
      case "web": return "Mrežni izvor, katalozi ga ne pokrivaju";
      case "unchecked": return "Nije provjeren";
    }
  },
  citedAt: (n: number) => `Navoda u tekstu: ${n}.`,
  criterion: (title: string) => `Kriterij rubrike: ${title}`,
  openCriterion: "Otvori kriterij",
  criterionClosed: "Bodovanje po ovom kriteriju ovdje nije otvoreno.",
  matched: (title: string) => `Zapis u katalogu: „${title}”`,
  retraction: (kind: keyof typeof RETRACTION, noticeDoi: string) => `${RETRACTION[kind]}${noticeDoi ? ` Obavijest: https://doi.org/${noticeDoi}` : ""}`,
  summary: (c: ReturnType<typeof stateCounts>) => {
    const parts = [
      `pronađeno ${c.found}${c.retracted ? `, od toga povučeno ${c.retracted}` : ""}`,
      c.weak ? `slično ${c.weak}` : "",
      c.missing ? `nije pronađeno ${c.missing}` : "",
      c.notIndexed ? `domaćih ${c.notIndexed}` : "",
      c.unchecked ? `nije provjereno ${c.unchecked}` : "",
    ].filter(Boolean);
    return `Izvora ${c.total}: ${parts.join(", ")}.`;
  },
} as const;
