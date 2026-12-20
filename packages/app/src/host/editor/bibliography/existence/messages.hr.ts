// LIT-PROVJERA-POSTOJANJA-LOGIKA: the words for the state of a source, the same for the student and the teacher. Each
// says what Crossref holds for the source, never what that means for the work; "not found" asks for a check by hand.
import type { ReferenceState } from "./model";

const RETRACTION = {
  retracted: "Rad je povučen; obavijest je u Crossrefu.",
  partial: "Dio rada je povučen; obavijest je u Crossrefu.",
  concern: "Izdavač je uz rad objavio izraz zabrinutosti.",
} as const;

export const existenceHr = {
  checking: "Provjeravam izvore u Crossrefu…",
  signedOut: "Sesija je istekla. Prijavite se ponovno.",
  note: "Provjera traži izvor u Crossrefu po naslovu, autorima i godini. Ishod je okviran: izvor koji Crossref nema ne znači da izvor ne postoji.",
  state: (state: ReferenceState): string => {
    switch (state.kind) {
      case "found": return "Pronađeno u Crossrefu";
      case "weak": return "Djelomično podudaranje u Crossrefu, provjeri zapis";
      case "notFound": return "Nije pronađeno u Crossrefu, provjeri ručno";
      case "notIndexed": return "Domaći izvor, provjeri u Hrčku ili Dabru";
      case "web": return "Mrežni izvor, Crossref ga ne pokriva";
      case "unchecked": return "Nije provjereno";
    }
  },
  matched: (title: string) => `Podudara se s: „${title}”`,
  retraction: (kind: keyof typeof RETRACTION) => RETRACTION[kind],
  summary: (c: { total: number; found: number; missing: number; weak: number; notIndexed: number; unchecked: number }) => {
    const parts = [
      c.found ? `${c.found} pronađeno` : "",
      c.weak ? `${c.weak} djelomično` : "",
      c.missing ? `${c.missing} nije pronađeno` : "",
      c.notIndexed ? `${c.notIndexed} domaći izvor` : "",
      c.unchecked ? `${c.unchecked} nije provjereno` : "",
    ].filter(Boolean);
    return `Izvori u Crossrefu (${c.total}): ${parts.join(", ") || "nema izvora"}.`;
  },
} as const;
