// Types of ./lekta-advice.mjs: only the parts ./advice.ts reads. Keep in step with the Lekta pin.
export function grammarLint(paragraphs: string[]): { paragraphIndex: number; kind: string; excerpt: string; suggestion: string }[];
export function analyzeNumericConsistency(input: { paragraphs: { index: number; text: string }[] }): {
  conflicts: { keyword: string; unit: string; values: string[]; occurrences: { paragraphIndex: number; value: string; excerpt: string }[] }[];
};
export function submissionLint(input: {
  paragraphs: { index: number; text: string; headingLevel: number | null }[];
  citations: { author: string; year: string; p: number; raw?: string }[];
  references: { text: string; author: string; year: string; p: number }[];
  referencesStart: number;
  language: string;
  currentYear: number;
}): { paragraphIndex: number; kind: string; severity: "error" | "warning" | "info"; excerpt: string; message: string }[];
