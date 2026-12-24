// Types of ./popravak.mjs for the host (see the comment there). Keep in step with src/repair/apply-fixers.ts and
// src/ui/repair-items.ts; popravak.test.ts runs the real functions.
import type { LektaReport, ReportProfileInfo } from "./izvjestaj.mjs";

export interface RepairItem { ruleId: string; fixerId: string; label: string; params: Record<string, unknown>; matchKeys?: string[] }
export interface ChangelogEntry { ruleId: string; fixerId: string; beforeLabel: string; afterLabel: string }
export interface IntegrityFailure { part: string; problem: string; offset?: number; preexisting?: boolean }
export interface RepairResult {
  docxBytes: Uint8Array;
  changelog: ChangelogEntry[];
  skipped: string[];
  skippedReasons: Record<string, string>;
  skippedActions?: Record<string, string[]>;
  integrityFailure?: IntegrityFailure;
  removedPackageParts?: string[];
}
/** Titles of the checks the repair was to solve and solved, those it did not, and those that passed before and no longer do. */
export interface CheckedOutcome { resolved: string[]; unresolved: string[]; broken: string[] }
export const FORM_FIXERS: readonly string[];
export const MAX_REPAIR_BYTES: number;
export function listProfiles(): ReportProfileInfo[];
export function cancelActiveAnalysis(): boolean;
export function isAnalysisCancelled(e: unknown): boolean;
export function planFromReport(report: LektaReport, profileId: string, workType?: string): Promise<RepairItem[]>;
export function planRepair(file: File, profileId: string, options?: { workType?: string; onProgress?: (percent: number, text: string) => void; current?: () => boolean }): Promise<{ report: LektaReport; items: RepairItem[] }>;
export function applyRepair(file: File, items: RepairItem[]): Promise<RepairResult>;
export function repairOutcome(before: LektaReport, after: LektaReport, items: readonly RepairItem[], skipped: readonly string[]): CheckedOutcome;
