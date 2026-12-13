import { describe, expect, it } from 'vitest';
import { analyzeVersion, compareFindingRevisions, linkVerdict, readCommentTasks } from './povijest.mjs';
import { writeZip } from '../src/repair/zip-codec.ts';

// WEB-LEKTA-POVIJEST: the host's door into Lekta's version history and Word comments. Invented text only.
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const enc = (s: string) => new TextEncoder().encode(s);
async function docx(paragraphs: string[], extra: { name: string; xml: string }[] = [], name = 'rad.docx'): Promise<File> {
  const body = paragraphs.map((p) => `<w:p><w:r><w:t xml:space="preserve">${p}</w:t></w:r></w:p>`).join('');
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body}<w:sectPr/></w:body></w:document>`;
  const bytes = await writeZip([{ name: 'word/document.xml', data: enc(xml) }, ...extra.map((e) => ({ name: e.name, data: enc(e.xml) }))]);
  return new File([bytes], name);
}

describe('povijest door', () => {
  it('reduces one analysis to a score, a fingerprint and a snapshot of check outcomes, without the text', async () => {
    const v = await analyzeVersion(await docx(['Uvod', 'Izmišljeni odlomak o mjerenju protoka vode.', 'Zaključak']), 'fpzg-politologija-zavrsni');
    expect(v.snapshot.findings.length).toBeGreaterThan(0);
    expect(v.snapshot.profileId).not.toBe('');
    expect(Object.keys(v.checkTitles).length).toBeGreaterThan(0);
    expect(JSON.stringify(v.snapshot)).not.toContain('Izmišljeni');
    // Without a real title the first heading is not an identity (Lekta's own rule).
    expect(v.fingerprint.titleNorm).toBe('');
  }, 60_000);
  it('compares two versions of the same work under the same rules', async () => {
    const a = await analyzeVersion(await docx(['Uvod', 'Prvi odlomak.', 'Zaključak']), 'fpzg-politologija-zavrsni');
    const b = await analyzeVersion(await docx(['Uvod', 'Prvi odlomak.', 'Drugi odlomak.', 'Zaključak']), 'fpzg-politologija-zavrsni');
    const delta = compareFindingRevisions(a.snapshot, b.snapshot);
    expect(typeof delta.comparable).toBe('boolean');
    expect(linkVerdict(a.fingerprint, b.fingerprint)).toMatch(/same|weak|different/);
  }, 60_000);
  it('rejects a comments part that is cut off instead of calling it "no comments"', async () => {
    const cut = `<w:comments ${W}><w:comment w:id="0"><w:p><w:r><w:t>Prored nije 1,5.</w:t></w:r></w:p>`;
    await expect(readCommentTasks(await docx(['Uvod'], [{ name: 'word/comments.xml', xml: cut }]))).rejects.toBeTruthy();
  });
  it('reads Word comments as tasks and says null for a file without comments', async () => {
    expect(await readCommentTasks(await docx(['Uvod']))).toBeNull();
    const comments = `<w:comments ${W}><w:comment w:id="0" w:author="Mentor"><w:p><w:r><w:t>Prored nije 1,5.</w:t></w:r></w:p></w:comment></w:comments>`;
    const tasks = await readCommentTasks(await docx(['Uvod'], [{ name: 'word/comments.xml', xml: comments }]));
    expect(tasks).toHaveLength(1);
    expect(tasks![0]).toMatchObject({ text: 'Prored nije 1,5.', userStatus: 'open', verification: 'not-verified' });
  });
});
