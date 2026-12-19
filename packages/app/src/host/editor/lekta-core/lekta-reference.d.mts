// Types of ./lekta-reference.mjs: only the parts the identity test reads. Keep in step with the Lekta pin.
export function headingNumberPrefix(text: string): string | null;
export function detectHeadingStructure(paragraphs: { index: number; text: string; headingLevel?: number | null }[]): {
  warnings: { kind: "skipped-level" | "orphan-level" | "inconsistent-level"; paragraphIndex: number }[];
};
export function analyzeRequiredSectionsStructure(input: {
  documentXml: string;
  paragraphs: { index: number; text: string; headingLevel?: number | null }[];
  profileRequiredSections?: { key?: string; label: string }[];
}): { candidates: { kind: string; present: boolean }[] };
export function manualTocCandidates(paragraphs: { index: number; text: string; headingLevel?: number | null }[]): { startParagraphIndex: number; endParagraphIndex: number }[];
