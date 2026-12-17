// Types of ./povijest.mjs for the host (see the comment there). Keep in step with src/history/* and
// src/mentor/comment-tasks.ts; povijest.test.ts runs the real functions.
import type { ReportProfileInfo } from './izvjestaj.d.mts';

export type { ReportProfileInfo };
export interface DocumentFingerprint { titleNorm: string; authorNorm: string; headings: string[] }
export type RevisionOutcome = 'pass' | 'fail' | 'unmeasurable';
export interface RevisionSnapshot {
  id: string; documentGroupId: string; profileId: string; rulesFingerprint: string; analysisContractVersion: string;
  findings: { ruleId: string; scopeKey: string | null; outcome: RevisionOutcome }[];
}
export interface RevisionDelta { comparable: boolean; reason: string | null; resolved: string[]; persisting: string[]; introduced: string[]; uncertain: string[] }
export interface VersionResult {
  fileName: string; generatedAt: string; score: number | null;
  fingerprint: DocumentFingerprint; snapshot: RevisionSnapshot; checkTitles: Record<string, string>;
}
export type LinkVerdict = 'same' | 'weak' | 'different';
export interface HistoryEntry { id: string; generatedAt: string; fileName: string; score: number; profile?: string; docFingerprint?: DocumentFingerprint | null }
export interface DocumentProgress {
  fileName: string; revisions: number; firstScore: number; latestScore: number; bestScore: number; delta: number;
  trend: 'up' | 'down' | 'flat'; firstAt: string; latestAt: string; entryIds: string[];
}
export interface CommentTask {
  id: string; commentId: string; text: string; authorLabel: string | null; anchorKey: string | null; linkedFindingIds: string[];
  userStatus: 'open' | 'addressed'; verification: 'not-verified' | 'formal-check-passed'; unsupported: boolean;
}
export function listProfiles(): ReportProfileInfo[];
export function analyzeVersion(file: File, profileId: string, options?: { onProgress?: (percent: number, text: string) => void; current?: () => boolean }): Promise<VersionResult>;
export function cancelActiveAnalysis(): boolean;
export function isAnalysisCancelled(e: unknown): boolean;
export function compareFindingRevisions(before: RevisionSnapshot, after: RevisionSnapshot): RevisionDelta;
export function linkVerdict(previous: DocumentFingerprint, next: DocumentFingerprint): LinkVerdict;
export function documentProgress(group: HistoryEntry[]): DocumentProgress;
export function readCommentTasks(file: File): Promise<CommentTask[] | null>;
export function markAddressed(task: CommentTask): CommentTask;
