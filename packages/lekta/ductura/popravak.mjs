// WEB-LEKTA-POPRAVAK: the one door the host's automatic repair of a .docx's form (packages/app/src/host/lekta/popravak)
// uses into Lekta's repair recipes. Everything runs in the browser: the file is analysed, repaired and checked again in
// this tab; nothing is sent and nothing is kept. Only FORM is repaired (margins, font, spacing, alignment, page
// numbers, heading and footnote format, empty paragraphs): a fixer that writes, moves or removes words is not on the
// list below, and the sentences of the work are never touched. The host type-checks stricter than Lekta, so it sees
// popravak.d.mts instead of this file; popravak.test.ts runs the real functions.
import { detectPassRegressions, dropStaleFieldRegressions, splitTemplateFillRegressions } from '../src/analysis/repair-regression.ts';
import { applyFixers } from '../src/repair/apply-fixers.ts';
import { DEEP_CAPABLE, defaultSelectedItems } from '../src/repair/default-selection.ts';
import { DOCX_MAX_UPLOAD_BYTES } from '../src/repair/docx-budget.ts';
import { verifiedOutcomeFrom } from '../src/repair/repair-outcome-verified.ts';
import { ensureRepairMapHeavy, repairEntriesFor } from '../src/profiles/profile-runtime-maps.ts';
import {
  buildRepairableItems, footnoteSpacingRepairableItem, footnoteTypographyRepairableItem, headingFormatRepairableItem,
  pageNumberAlignmentRepairableItem, pageNumberingRepairableItem, paragraphSpacingRepairableItem, universalRepairableItems,
} from '../src/ui/repair-items.ts';
import { analyzeReport, resolveProfile } from './izvjestaj.mjs';

export { listProfiles } from './izvjestaj.mjs';
export { cancelActiveAnalysis, isAnalysisCancelled } from './izvjestaj.mjs';

/**
 * The fixers that change only how the work looks. The title page, captions, bibliography, citations, required sections,
 * consistency, typography of quotation marks, letter case of headings, links, metadata, fields and the final inspector
 * are left out on purpose: they write, rename or remove content, or need a word processor to update fields.
 */
export const FORM_FIXERS = Object.freeze([
  'margins-fixer', 'paper-size-fixer', 'font-fixer', 'line-spacing-fixer', 'alignment-fixer', 'paragraph-spacing-fixer',
  'page-numbering-fixer', 'footer-page-fixer', 'empty-paragraph-fixer', 'footnote-spacing-fixer',
  'page-number-alignment-fixer', 'heading-format-fixer', 'footnote-typography-fixer',
]);

/** The biggest file the repair opens, Lekta's own limit for a work in the browser. */
export const MAX_REPAIR_BYTES = DOCX_MAX_UPLOAD_BYTES;

/**
 * The repairs Lekta would make to this work by the rules of the profile, from its report: the violated form rules only,
 * each with the value taken from the profile (never typed in here).
 * @param {any} report Lekta's report of the work (analyzeReport)
 * @param {string} profileId
 * @param {string} [workType]
 */
export async function planFromReport(report, profileId, workType) {
  const { profile } = await resolveProfile(profileId, workType);
  await ensureRepairMapHeavy();
  const checks = Array.isArray(report.checks) ? report.checks : [];
  const issues = Array.isArray(report.issues) ? report.issues : [];
  const all = [
    ...buildRepairableItems(checks, profile, repairEntriesFor(profileId)),
    ...universalRepairableItems(issues),
    ...paragraphSpacingRepairableItem(checks, profile, report),
    ...footnoteSpacingRepairableItem(checks, profile),
    ...pageNumberAlignmentRepairableItem(checks, profile),
    ...headingFormatRepairableItem(checks, profile),
    ...footnoteTypographyRepairableItem(checks, profile),
    ...pageNumberingRepairableItem(report, profile),
  ];
  const seen = new Set();
  return defaultSelectedItems(all)
    .filter((item) => FORM_FIXERS.includes(item.fixerId))
    .filter((item) => (seen.has(item.ruleId) ? false : (seen.add(item.ruleId), true)))
    .map((item) => ({ ruleId: item.ruleId, fixerId: item.fixerId, label: item.label, params: item.params, matchKeys: item.matchKeys ?? [] }));
}

/**
 * Analyses the work and plans its repair. In a worker where the browser has one, else on the main thread.
 * @param {File} file
 * @param {string} profileId
 * @param {{ workType?: string; onProgress?: (percent: number, text: string) => void; current?: () => boolean }} [options]
 */
export async function planRepair(file, profileId, options = {}) {
  const report = await analyzeReport(file, profileId, options);
  const items = await planFromReport(report, profileId, options.workType);
  return { report, items };
}

/**
 * Applies the planned repairs to a copy of the file's bytes; the chosen file itself is never written. Returns Lekta's own
 * result: the repaired bytes, what changed, what was skipped and why, and an integrity failure when the repaired package
 * would not be sound (then the bytes are the original ones and nothing was applied).
 * @param {File} file
 * @param {{ ruleId: string; fixerId: string; params: Record<string, unknown> }[]} items
 */
export async function applyRepair(file, items) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  // Direct formatting overrides the styles, so the fixers that can clear it do (Lekta's own default, DEEP_CAPABLE).
  const requests = items.filter((i) => FORM_FIXERS.includes(i.fixerId)).map((i) => ({
    fixerId: i.fixerId, ruleId: i.ruleId, params: DEEP_CAPABLE.has(i.fixerId) ? { ...i.params, deep: true } : i.params,
  }));
  return applyFixers(bytes, requests);
}

/**
 * What the repair really solved, from the checks before it and the checks of the repaired copy, the way Lekta's own
 * page puts it together: a check counts as solved only when it failed before and passes now, never because the score
 * rose. A table of contents Word will refresh on opening is not counted as broken. Titles of checks, not ids.
 * @param {any} before Lekta's report of the work
 * @param {any} after Lekta's report of the repaired copy
 * @param {{ ruleId: string; matchKeys?: string[] }[]} items the repairs that were asked for
 * @param {string[]} skipped rule ids Lekta skipped
 */
export function repairOutcome(before, after, items, skipped) {
  const selected = items.map((i) => ({ ...i, matchKeys: i.matchKeys ?? [] }));
  const verified = verifiedOutcomeFrom({ before: before.checks, after: after.checks, selected, skippedRuleIds: skipped, integrity: 'passed' });
  const broken = splitTemplateFillRegressions(dropStaleFieldRegressions(detectPassRegressions(before.checks, after.checks), after), after.checks);
  const titles = new Map([...after.checks, ...before.checks].filter((c) => c.id).map((c) => [c.id, c.title]));
  const named = (/** @type {string[]} */ ids) => ids.map((id) => titles.get(id) ?? id);
  return {
    resolved: named(verified.resolvedIds),
    unresolved: named([...verified.unresolvedIds, ...verified.skippedIds]),
    broken: broken.regressions.map((r) => r.title),
  };
}
