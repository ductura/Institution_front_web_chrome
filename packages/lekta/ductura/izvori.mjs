// WEB-LEKTA-IZVORI: the one door the host's check against the student's own sources (packages/app/src/host/lekta/izvori)
// uses into Lekta's logic. Everything runs in the browser: Lekta's worker (or, without one, the main thread) reads the
// chosen files and compares them; nothing is sent and nothing is kept. The host type-checks stricter than Lekta, so it
// sees izvori.d.mts instead of these sources; at run time this file is the one that runs.
import { analyzeSourceCrossCheckOffThread, cancelActiveSourceCrossCheck } from '../src/analysis/source-cross-check-client.ts';
import { extractSourceMaterialText } from '../src/analysis/source-material-text.ts';
import { splitAtStopPhrases } from '../src/analysis/source-overlap.ts';
import { ZipReader } from '../src/docx/parser.ts';
import { extractDocxText } from '../src/tools/docx-text.ts';

export { analyzeSourceCrossCheckOffThread, cancelActiveSourceCrossCheck, splitAtStopPhrases };

/** The file types Lekta reads as text, for the work and for the sources alike (source-material-text.ts). */
export const READABLE_EXTENSIONS = ['.docx', '.txt', '.md'];

/** Plain text types: Lekta splits their paragraphs on blank lines written as bare LF. */
const PLAIN_TEXT = /\.(txt|md)$/i;

/**
 * A plain text work with Windows (CRLF) or old Mac (CR) line endings, rewritten to LF in memory, so its blank lines
 * still split paragraphs; any other file as it is. Nothing is written anywhere.
 * @param {File} file
 */
async function withLfLineEndings(file) {
  if (!PLAIN_TEXT.test(file.name || '')) return file;
  const text = await file.text();
  if (!text.includes('\r')) return file;
  return new File([text.replace(/\r\n?/g, '\n')], file.name, { type: file.type, lastModified: file.lastModified });
}

const DOCX = /\.docx$/i;

/**
 * The paragraphs of a DOCX work, one per w:p, read with Lekta's own ZIP reader and text extraction. Lekta's
 * extractSourceMaterialText writes a manual line break (Shift+Enter, w:br or w:cr) as the same newline that ends a
 * paragraph and then splits on it, so one paragraph would become several short ones: they fall under the overlap
 * check's minimum length and shift the numbers of the paragraphs after them. Here a manual break is a space.
 * @param {File} file
 */
async function docxParagraphs(file) {
  const xml = await new ZipReader(await file.arrayBuffer()).text('word/document.xml');
  return xml.split(/<\/w:p>/)
    .map((chunk) => extractDocxText(chunk).replace(/[ \t]*\n[ \t]*/g, ' ').trim())
    .filter(Boolean);
}

/**
 * The paragraphs of the student's work from a chosen file, by Lekta's own extraction, numbered from 1 in reading
 * order; line endings and manual line breaks do not change them. Throws Lekta's UnsupportedSourceMaterialError for
 * any other type.
 * @param {File} file
 */
export async function workParagraphsFromFile(file) {
  const paragraphs = DOCX.test(file.name || '')
    ? await docxParagraphs(file)
    : (await extractSourceMaterialText(await withLfLineEndings(file))).paragraphs;
  return paragraphs.map((text, i) => ({ index: i + 1, text }));
}
