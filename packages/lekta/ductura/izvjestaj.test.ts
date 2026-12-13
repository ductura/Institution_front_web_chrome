import { describe, expect, it } from 'vitest';
import { analyzeReport, listProfiles, resolveProfile } from './izvjestaj.mjs';
import { writeZip } from '../src/repair/zip-codec.ts';

// WEB-LEKTA-DOCX: the host's door into Lekta's full report of a .docx; izvjestaj.d.mts describes exactly these.
// Invented text only.
async function docx(paragraphs: string[]): Promise<File> {
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const body = paragraphs.map((p) => `<w:p><w:r><w:t xml:space="preserve">${p}</w:t></w:r></w:p>`).join('');
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body}<w:sectPr/></w:body></w:document>`;
  const bytes = await writeZip([{ name: 'word/document.xml', data: new TextEncoder().encode(xml) }]);
  return new File([bytes], 'rad.docx');
}

describe('izvjestaj', () => {
  it('lists the registry profiles with a faculty name each, without reading the heavy rules', () => {
    const profiles = listProfiles();
    expect(profiles.length).toBeGreaterThan(400);
    const fpzg = profiles.find((p) => p.id === 'fpzg-politologija-zavrsni');
    expect(fpzg).toMatchObject({ unitId: 'fpzg', status: 'verified' });
    expect(fpzg?.unitName).not.toBe('fpzg');
  });
  it('composes the profile from the registry entry and takes a work type the entry has, else its first', async () => {
    const first = await resolveProfile('fpzg-politologija-zavrsni');
    expect(first.profile.name).toContain('Politologija');
    const other = await resolveProfile('fpzg-politologija-zavrsni', 'nepostojeca-vrsta');
    expect(other.workType).toBe(first.workType);
    await expect(resolveProfile('nema-takvog')).rejects.toThrow('Unknown profile');
  });
  it('gives the score, the categories, the checks and the findings of the whole report, in this process', async () => {
    const file = await docx(['Uvod', 'Izmišljeni odlomak o mjerenju protoka vode u gradskom vodovodu.', 'Zaključak']);
    const progress: number[] = [];
    const report = await analyzeReport(file, 'fpzg-politologija-zavrsni', { onProgress: (p) => progress.push(p) });
    expect(report.file.name).toBe('rad.docx');
    expect(report.profile).toContain('Politologija');
    expect(report.score === null || (report.score >= 0 && report.score <= 100)).toBe(true);
    expect(report.checks.length).toBeGreaterThan(0);
    expect(Object.keys(report.categories).length).toBeGreaterThan(0);
    expect(Array.isArray(report.issues)).toBe(true);
    expect(progress.length).toBeGreaterThan(0);
  }, 60_000);
  it('does not start reading the file when the caller no longer wants the run once the rules have loaded', async () => {
    const file = await docx(['Uvod']);
    const err = await analyzeReport(file, 'fpzg-politologija-zavrsni', { current: () => false }).catch((e) => e);
    expect(err).toMatchObject({ name: 'AnalysisCancelledError' });
  }, 60_000);
  it('rejects a file that is not a DOCX', async () => {
    await expect(analyzeReport(new File(['nije docx'], 'rad.docx'), 'fpzg-politologija-zavrsni')).rejects.toBeTruthy();
  }, 60_000);
});
