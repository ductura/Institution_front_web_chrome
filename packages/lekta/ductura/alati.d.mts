// Types of ./alati.mjs for the host (see the comment there). Keep in step with src/tools/*.ts; alati.test.ts runs the real functions.
export type SourceType = 'knjiga' | 'poglavlje' | 'clanak' | 'mrezni' | 'zavrsni' | 'propis';
export type CitationStyle = 'autor-godina' | 'apa' | 'harvard' | 'chicago-author-date' | 'fusnota' | 'ieee' | 'vancouver';
export interface CitationInput {
  type: SourceType; authors?: string; title?: string; container?: string; editor?: string; year?: string; publisher?: string;
  place?: string; volume?: string; issue?: string; pages?: string; url?: string; doi?: string; accessed?: string; institution?: string;
}
export interface CitationResult { citation: string; inText: string; missing: string[] }
export function formatCitation(inp: CitationInput, style: CitationStyle): CitationResult;
export const SOURCE_TYPE_FIELDS: Record<SourceType, { key: keyof CitationInput; recommended?: boolean }[]>;

export type BibSortMode = 'alphabetical' | 'appearance';
export interface BibResult {
  entries: { text: string; issues: string[] }[]; inputCount: number; duplicatesRemoved: number;
  removedDuplicates: { text: string; mappedTo: string }[]; withIssues: number; sortMode: BibSortMode;
}
export function organizeBibliography(raw: string, opts?: { sort?: BibSortMode }): BibResult;
export function bibliographyText(result: BibResult): string;

export interface TextMetrics {
  words: number; charsWithSpaces: number; charsWithoutSpaces: number; pages: number; kartice: number; sentences: number; paragraphs: number; readingMinutes: number;
}
export function countText(input: string): TextMetrics;

export type StatementHeading = 'Izjava o izvornosti' | 'Izjava o akademskoj čestitosti';
export interface StatementInput { heading?: StatementHeading; author?: string; workType?: string; title?: string; place?: string; date?: string; oib?: string; jmbag?: string }
export interface StatementModel { heading: string; body: string; placeDate: string; signatureName: string; identifiers: string; missing: string[] }
export function buildStatement(input: StatementInput): StatementModel;
export function statementText(model: StatementModel): string;

export interface TitlePageInput {
  university?: string; faculty?: string; study?: string; author?: string; studentId?: string; course?: string; title?: string; subtitle?: string;
  workType?: string; mentor?: string; mentorLabel?: string; comentor?: string; comentorLabel?: string; place?: string; year?: string;
}
export interface TitleLine { role: string; text: string; group?: number }
export interface TitlePageModel { lines: TitleLine[]; missing: string[]; templateId?: string }
/** An opaque template: the host only passes it from selectTemplate to buildTitlePage. */
export interface TitlePageTemplate { readonly id: string; readonly name: string; readonly unitId: string }
export interface TemplateSelection { template: TitlePageTemplate | null; provenance: 'official' | 'derived' | 'generic'; levelReused?: boolean }
/** The index of templates has no layout until the heavy part is loaded; selectTemplate needs it. */
export function ensureTemplatesHeavy(): Promise<void>;
export function templatesHeavyLoaded(): boolean;
export function selectTemplate(unitId: string | null | undefined, level: string): TemplateSelection;
export function buildTitlePage(input: TitlePageInput, template?: TitlePageTemplate): TitlePageModel;
export function titlePageText(model: TitlePageModel): string;

export function unitUniversities(): Record<string, string>;
export function unitNames(): Record<string, string>;
export function templateUnitIds(): string[];
