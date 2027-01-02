// Types of ./izvjestaj.mjs for the host (see the comment there). Keep in step with src/analysis/analyze-docx.ts;
// izvjestaj.test.ts runs the real functions.
export interface ReportProfileInfo { id: string; unitId: string; unitName: string; university: string; programs: string[]; workTypes: string[]; status: string }
export interface ReportCheck {
  id?: string | null; category: string; title: string; status: string; earned: number; max: number; scored?: boolean;
  detail: string; issue?: ReportIssue | null;
}
export interface ReportIssue { severity: string; category: string; title: string; detail: string; where?: string; paragraphs?: number[] }
export interface LektaReport {
  profile: string; profileStatus?: string; score: number | null;
  file: { name: string; size: number };
  checks: ReportCheck[]; issues: ReportIssue[];
  categories: Record<string, { earned: number; max: number }>;
  stats: { words: number; paragraphs: number; headings: number; references: number; footnotes: number; tables: number; images: number };
  details: Record<string, unknown>;
}
export function listProfiles(): ReportProfileInfo[];
export function resolveProfile(profileId: string, workType?: string): Promise<{ profile: Record<string, unknown>; workType: string; citationStyle: string }>;
export function analyzeReport(file: File, profileId: string, options?: { workType?: string; onProgress?: (percent: number, text: string) => void; current?: () => boolean }): Promise<LektaReport>;
/** Stops a running analysis; true when one was running. */
export function cancelActiveAnalysis(): boolean;
export function isAnalysisCancelled(e: unknown): boolean;
