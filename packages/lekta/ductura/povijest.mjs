// WEB-LEKTA-POVIJEST: the one door the host's progress and comments page (packages/app/src/host/lekta/povijest) uses
// into Lekta's version history (src/history/*) and its Word comments as tasks (src/mentor/comment-tasks.ts).
// Everything runs in the browser: the chosen files are read here, nothing is sent and nothing is kept. The host
// type-checks stricter than Lekta, so it sees povijest.d.mts instead of these sources; povijest.test.ts runs the real
// functions.
import { analyzeReport, cancelActiveAnalysis, isAnalysisCancelled, listProfiles } from './izvjestaj.mjs';
import { compareFindingRevisions } from '../src/history/finding-revisions.ts';
import { documentProgress } from '../src/history/progress.ts';
import { linkVerdict, storedRevisionFromResult } from '../src/history/revision-snapshot.ts';
import { ZipReader, parseXml } from '../src/docx/parser.ts';
import { extractCommentTasks, markAddressed } from '../src/mentor/comment-tasks.ts';

export { analyzeReport, cancelActiveAnalysis, isAnalysisCancelled, listProfiles, compareFindingRevisions, documentProgress, linkVerdict, markAddressed };

/** All versions of one session are compared as one work: whether they really are is decided by linkVerdict, not here. */
const GROUP = 'povijest';

/**
 * Lekta's analysis of one version, reduced to what the comparison needs: the score, the document fingerprint, the
 * snapshot of outcomes per check and the titles of the checks. No paragraph, heading or file name enters the snapshot.
 * @param {File} file
 * @param {string} profileId
 * @param {{ onProgress?: (percent: number, text: string) => void; current?: () => boolean }} [options]
 */
export async function analyzeVersion(file, profileId, options = {}) {
  const report = await analyzeReport(file, profileId, options);
  const stored = storedRevisionFromResult(/** @type {any} */ (report), GROUP);
  return {
    fileName: file.name,
    generatedAt: typeof (/** @type {any} */ (report).generatedAt) === 'string' ? /** @type {any} */ (report).generatedAt : '',
    score: report.score,
    fingerprint: stored.fingerprint,
    snapshot: stored.snapshot,
    checkTitles: stored.checkTitles,
  };
}

/** Word comments of one .docx as tasks; `null` when the file has none (no word/comments.xml). Read here, sent nowhere. */
/** @param {File} file */
export async function readCommentTasks(file) {
  const zip = new ZipReader(await file.arrayBuffer());
  const names = new Set(zip.names());
  if (!names.has('word/comments.xml')) return null;
  const [commentsXml, documentXml, commentsExtendedXml] = await Promise.all([
    zip.text('word/comments.xml'),
    zip.text('word/document.xml'),
    names.has('word/commentsExtended.xml') ? zip.text('word/commentsExtended.xml') : Promise.resolve(null),
  ]);
  // The comment extraction reads text with patterns and would call a cut-off file "no comments": a part that is not
  // well-formed XML is an unreadable file, so the page says so instead.
  for (const [xml, label] of [[commentsXml, 'comments'], [documentXml, 'document'], [commentsExtendedXml, 'commentsExtended']]) {
    if (xml) parseXml(xml, label);
  }
  return extractCommentTasks({ commentsXml, documentXml, commentsExtendedXml });
}
