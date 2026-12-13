// Types of ./jezgra.mjs for the host (see the comment there). Keep in step with src/analysis/*.ts; jezgra.test.ts runs the real functions.
export type Confidence = 'high' | 'medium' | 'low';

export interface HeadingParagraph { index: number; text: string; styleId?: string | null; styleName?: string | null; headingLevel?: number | null }
export interface HeadingStructureResult {
  candidates: { paragraphIndex: number; text: string; proposedLevel: number; confidence: Confidence; existingHeading: boolean }[];
  existingHeadings: { paragraphIndex: number; text: string; level: number; numbered?: boolean; numberPrefix?: string | null }[];
  warnings: { kind: 'skipped-level' | 'orphan-level' | 'inconsistent-level'; paragraphIndex: number; message: string }[];
  summary: { total: number; highConfidence: number; needsConfirmation: number };
}
export function detectHeadingStructure(paragraphs: HeadingParagraph[], rules?: { maxLevel?: number; romanLevelOneAllowed?: boolean }): HeadingStructureResult;

export interface HeadingNumberingPlan {
  mappings: { paragraphIndex: number; text: string; level: number; numbered: boolean; removeManualNumbering: boolean; manualPrefix: string | null; existingHeading: boolean }[];
  warnings: string[];
  summary: { total: number; numbered: number; unnumbered: number; removeManualPrefixes: number; needsConfirmation: number };
  tocComparison: { hasTocField: boolean; tocEntryCount: number; expectedHeadingCount: number; status: 'not-present' | 'count-match' | 'count-mismatch' | 'unknown' };
}
export function buildHeadingNumberingPlan(
  structure: HeadingStructureResult,
  rules: unknown,
  toc?: { hasTocField?: boolean; tocEntryCount?: number },
): HeadingNumberingPlan | null;

export type RequiredSectionKind = 'summary-hr' | 'abstract' | 'keywords-hr' | 'keywords-en' | 'originality-statement' | 'abbreviation-list' | 'figure-list' | 'table-list' | 'appendices';
export interface RequiredSectionsStructure {
  candidates: { id: string; kind: RequiredSectionKind; label: string; confidence: Confidence; present: boolean; warnings: string[] }[];
  warnings: string[];
  summary: { required: number; present: number; missing: number; text: string };
}
export function analyzeRequiredSectionsStructure(input: {
  documentXml: string;
  paragraphs: readonly { index: number; text: string; headingLevel?: number | null }[];
  profileRequiredSections?: { key?: string; label: string; terms?: string[]; aliases?: string[]; required?: boolean }[];
  rules?: { order: RequiredSectionKind[]; labels: Partial<Record<RequiredSectionKind, string>> };
  elementStructure?: { lists?: { table?: boolean; figure?: boolean; chart?: boolean } };
}): RequiredSectionsStructure;

export type ElementKind = 'table' | 'figure' | 'chart';
export interface ElementStructure {
  candidates: { id: string; kind: ElementKind; ordinal: number; confidence: Confidence; existingCaption?: { paragraphIndex: number; rawText: string; label: string; description: string }; source?: { paragraphIndex: number; text: string } }[];
  references: { kind?: ElementKind; paragraphIndex?: number }[];
  lists: { table: boolean; figure: boolean; chart: boolean };
  warnings: string[];
  summary: { total: number; withCaption: number; missingCaption: number; manualNumbering: number; sourcesMissing: number; byKind: Record<ElementKind, number> };
}
export function analyzeElementStructure(doc: unknown, paragraphs: readonly { index: number; text: string }[]): ElementStructure;

export interface ConsistencyStructure {
  groups: { id: string; zone: string; label: string; confidence: Confidence; variants: { text: string; count: number }[] }[];
  metadataMismatches: unknown[];
  summary: { groups: number; variants: number; occurrences: number; text: string };
}
export function analyzeConsistencyStructure(input: {
  documentXml: string;
  paragraphs?: readonly { index: number; text: string; headingLevel?: number | null }[];
  elementStructure?: unknown;
  rules?: { preferredLanguage?: 'hr' | 'en' };
}): ConsistencyStructure;

export function parseDocumentXml(xml: string): unknown;

export interface TextMetrics {
  words: number; charsWithSpaces: number; charsWithoutSpaces: number; pages: number; kartice: number; sentences: number; paragraphs: number; readingMinutes: number;
}
export function countText(input: string): TextMetrics;
