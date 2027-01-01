// Types of ./izvori.mjs for the host (see the comment there). Keep in step with src/analysis/source-*.ts;
// izvori.test.ts runs the real functions.
export interface WorkParagraph { index: number; text: string }
export type ClaimKind = 'number-unit' | 'hrn-norm' | 'project-code' | 'bare-number';
export interface ExtractedClaim { kind: ClaimKind; raw: string; paragraphIndex: number }
export interface ClaimSourceMatch { fileName: string; found: boolean; context: string | null }
export interface ClaimCrossCheckResult { claim: ExtractedClaim; foundInAnySource: boolean; perSource: ClaimSourceMatch[] }
export interface SourceOverlapBestMatch { sourceFileName: string; overlapCount: number; sampleNgram: string }
export interface SourceOverlapFinding { paragraphIndex: number; excerpt: string; looksMarked: boolean; bestMatch: SourceOverlapBestMatch | null; flagged: boolean }
export interface SourceOverlapReport { version: 1; paragraphsScanned: number; sourceFilesUsed: number; findings: SourceOverlapFinding[]; flaggedCount: number }
export interface SourceCrossCheckResult {
  version: 1;
  sourceFiles: { fileName: string; paragraphCount: number }[];
  overlap: SourceOverlapReport;
  claims: ClaimCrossCheckResult[];
  summary: { paragraphsFlagged: number; claimsChecked: number; claimsFound: number; claimsNotFound: number; text: string };
}
export interface SourceOverlapOptions { n?: number; minParagraphWords?: number; minOverlapCount?: number }

/** In a worker where the browser has one, else on the main thread; rejects with the reason (name and message). */
export function analyzeSourceCrossCheckOffThread(
  thesisParagraphs: WorkParagraph[], sourceFiles: File[], options?: { overlap?: SourceOverlapOptions },
): Promise<SourceCrossCheckResult>;
/** Stops a running check; true when one was running. */
export function cancelActiveSourceCrossCheck(): boolean;
/** The words between common phrases, which the comparison leaves out. */
export function splitAtStopPhrases(words: string[]): string[][];
export const READABLE_EXTENSIONS: readonly string[];
export function workParagraphsFromFile(file: File): Promise<WorkParagraph[]>;
