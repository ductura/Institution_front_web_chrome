// Types of ./lekta-typography.mjs: only the parts ./typography.ts reads. Keep in step with the Lekta pin.
type Add = (category: string, start: number, end: number, proposed: string) => void;
export function categoryForSafe(text: string, add: Add, following?: string): void;
export function profileOccurrences(text: string, rules: { percentSpacing?: "nbsp" }, add: Add): void;
export function riskyText(text: string): boolean;
export function typoLint(paragraphs: string[], bibliographyStart?: number): { paragraphIndex: number; kind: string; excerpt: string; suggestion: string }[];
export const KIND_LABELS_HR: Readonly<Record<string, string>>;
export const KIND_HOMOGLIF_CIRILICA: string;
export const KIND_DECIMALNI_SEPARATOR: string;
export const KIND_RAZMAK_UZ_ZAGRADU: string;
