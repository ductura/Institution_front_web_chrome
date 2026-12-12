import { describe, expect, it } from 'vitest';
import { analyzeSourceCrossCheckOffThread, cancelActiveSourceCrossCheck, READABLE_EXTENSIONS, workParagraphsFromFile } from './izvori.mjs';

// WEB-LEKTA-IZVORI: the host's door into Lekta's check against the student's own sources; izvori.d.mts describes
// exactly these. Invented text only.
const SHARED = 'izmišljena rečenica o mjerenju protoka vode u gradskom vodovodu tijekom ljetnih mjeseci pokazuje stabilan rast potrošnje';
const WORK = `Uvodni odlomak bez ičega posebnog.\n\n${SHARED} u svim četvrtima grada.\n\nIzmjereno je 42 kW i 310 mm tijekom pokusa.`;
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
  it('refuses a type Lekta does not read, by name, and has nothing to stop when nothing runs', async () => {
    expect(READABLE_EXTENSIONS).toEqual(['.docx', '.txt', '.md']);
    await expect(workParagraphsFromFile(new File(['x'], 'rad.pdf'))).rejects.toMatchObject({ name: 'UnsupportedSourceMaterialError' });
    await expect(analyzeSourceCrossCheckOffThread([{ index: 1, text: SHARED }], [new File(['x'], 'izvor.pdf')]))
      .rejects.toMatchObject({ name: 'UnsupportedSourceMaterialError' });
    expect(cancelActiveSourceCrossCheck()).toBe(false);
  });
});
