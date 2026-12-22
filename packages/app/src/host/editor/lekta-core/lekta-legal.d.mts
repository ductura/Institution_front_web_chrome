// Types of ./lekta-legal.mjs: only the parts the core reads. Keep in step with the Lekta pin.
export type LegalProblemKind = "opcit" | "opcitAuthor" | "shortTitle" | "lawOpCit" | "ibid" | "ibidCapital" | "id" | "gazette" | "lawAcronym" | "completeness";
export function buildLegalCitationEngine(
  footnotes: { id: number; text: string }[],
  refs: { p: number; text: string }[],
  paragraphs: { text: string }[],
): {
  problems: { kind: LegalProblemKind; note: number; message: string }[];
  bibliographyMissing: { note: number; author: string; year: string; title: string }[];
  bibliographyUncited: { paragraph: number; text: string }[];
  summary: { footnotes: number };
};
