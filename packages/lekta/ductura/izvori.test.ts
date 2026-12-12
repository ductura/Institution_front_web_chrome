import { describe, expect, it } from 'vitest';
import { analyzeSourceCrossCheckOffThread, cancelActiveSourceCrossCheck, READABLE_EXTENSIONS, workParagraphsFromFile } from './izvori.mjs';
import { extractSourceMaterialText } from '../src/analysis/source-material-text.ts';
import { writeZip } from '../src/repair/zip-codec.ts';

// WEB-LEKTA-IZVORI: the host's door into Lekta's check against the student's own sources; izvori.d.mts describes
// exactly these. Invented text only.
const SHARED = 'izmišljena rečenica o mjerenju protoka vode u gradskom vodovodu tijekom ljetnih mjeseci pokazuje stabilan rast potrošnje';
const WORK = `Uvodni odlomak bez ičega posebnog.\n\n${SHARED} u svim četvrtima grada.\n\nIzmjereno je 42 kW i 310 mm tijekom pokusa.`;

/** A DOCX whose document.xml holds these paragraphs; a manual line break (Shift+Enter) is written as `|br|`. */
async function docx(paragraphs: string[]): Promise<File> {
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const body = paragraphs
    .map((p) => `<w:p><w:r>${p.split('|br|').map((t) => `<w:t xml:space="preserve">${t}</w:t>`).join('<w:br/>')}</w:r></w:p>`)
    .join('');
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body}<w:sectPr/></w:body></w:document>`;
  const bytes = await writeZip([{ name: 'word/document.xml', data: new TextEncoder().encode(xml) }]);
  return new File([bytes], 'rad.docx');
}
const SOURCE = `Izvještaj projekta.\n\n${SHARED} prema podacima iz 2024.\n\nSnaga iznosi 42 kW.`;

describe('izvori', () => {
  it('reads the work into numbered paragraphs and finds the verbatim overlap and the claims missing from the source', async () => {
    const work = await workParagraphsFromFile(new File([WORK], 'rad.txt'));
    expect(work.map((p) => p.index)).toEqual([1, 2, 3]);
    const result = await analyzeSourceCrossCheckOffThread(work, [new File([SOURCE], 'izvjestaj.md')]);
    expect(result.sourceFiles).toEqual([{ fileName: 'izvjestaj.md', paragraphCount: 3 }]);
    expect(result.overlap.findings.map((f) => [f.paragraphIndex, f.flagged])).toEqual([[2, true]]);
    const found = Object.fromEntries(result.claims.map((c) => [c.claim.raw, c.foundInAnySource]));
    expect(found['42 kW']).toBe(true);
    expect(found['310 mm']).toBe(false);
  });
  it('splits a work with Windows (CRLF) or old Mac (CR) line endings into the same paragraphs and findings as with LF', async () => {
    const lf = await workParagraphsFromFile(new File([WORK], 'rad.txt'));
    for (const eol of ['\r\n', '\r']) {
      const work = await workParagraphsFromFile(new File([WORK.replace(/\n/g, eol)], 'rad.md'));
      expect(work).toEqual(lf);
      const result = await analyzeSourceCrossCheckOffThread(work, [new File([SOURCE], 'izvjestaj.md')]);
      expect(result.overlap.findings.map((f) => [f.paragraphIndex, f.flagged])).toEqual([[2, true]]);
    }
  });
  it('keeps a DOCX paragraph with manual line breaks as one paragraph, so its overlap is found and later numbers hold', async () => {
    // SHARED (17 words) + 'u svim četvrtima grada' broken after the 9th word: two lines of 9 and 12 words.
    const words = `${SHARED} u svim četvrtima grada`.split(' ');
    const broken = `${words.slice(0, 9).join(' ')}|br|${words.slice(9).join(' ')}`;
    const file = await docx(['Uvodni odlomak bez ičega posebnog.', broken, 'Izmjereno je 42 kW|br|i 310 mm tijekom pokusa.']);
    // Without the adapter's own reading, Lekta splits on the break: five fragments, each line under 15 words.
    expect((await extractSourceMaterialText(file)).paragraphs).toHaveLength(5);
    const work = await workParagraphsFromFile(file);
    expect(work).toEqual([
      { index: 1, text: 'Uvodni odlomak bez ičega posebnog.' },
      { index: 2, text: words.join(' ') },
      { index: 3, text: 'Izmjereno je 42 kW i 310 mm tijekom pokusa.' },
    ]);
    const result = await analyzeSourceCrossCheckOffThread(work, [new File([SOURCE], 'izvjestaj.md')]);
    expect(result.overlap.findings.map((f) => [f.paragraphIndex, f.flagged])).toEqual([[2, true]]);
    expect(result.claims.map((c) => [c.claim.raw, c.claim.paragraphIndex])).toContainEqual(['310 mm', 3]);
  });
  it('refuses a type Lekta does not read, by name, and has nothing to stop when nothing runs', async () => {
    expect(READABLE_EXTENSIONS).toEqual(['.docx', '.txt', '.md']);
    await expect(workParagraphsFromFile(new File(['x'], 'rad.pdf'))).rejects.toMatchObject({ name: 'UnsupportedSourceMaterialError' });
    await expect(analyzeSourceCrossCheckOffThread([{ index: 1, text: SHARED }], [new File(['x'], 'izvor.pdf')]))
      .rejects.toMatchObject({ name: 'UnsupportedSourceMaterialError' });
    expect(cancelActiveSourceCrossCheck()).toBe(false);
  });
});
