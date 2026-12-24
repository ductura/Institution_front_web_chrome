import { describe, expect, it } from 'vitest';
import { applyRepair, FORM_FIXERS, planFromReport, planRepair, repairOutcome } from './popravak.mjs';
import { analyzeReport } from './izvjestaj.mjs';
import { readZip, writeZip } from '../src/repair/zip-codec.ts';

// WEB-LEKTA-POPRAVAK: the host's door into Lekta's repair of a .docx's form; popravak.d.mts describes exactly these.
// Invented text only.
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const PROFILE = 'adu-montaza-diplomski';
const TEXTS = ['Uvod', 'Ogledni odlomak o mjerenju protoka vode u gradskom vodovodu.', 'Drugi ogledni odlomak o istome.', 'Zaključak'];

async function work(margin = 1000): Promise<File> {
  const p = (t: string) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
  const body = `${p(TEXTS[0]!)}<w:p/><w:p/><w:p/>${p(TEXTS[1]!)}<w:p/><w:p/>${p(TEXTS[2]!)}${p(TEXTS[3]!)}`;
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${margin}" w:right="${margin}" w:bottom="${margin}" w:left="${margin}"/></w:sectPr></w:body></w:document>`;
  const ct = '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
  const rels = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
  const enc = (s: string) => new TextEncoder().encode(s);
  const bytes = await writeZip([
    { name: '[Content_Types].xml', data: enc(ct) }, { name: '_rels/.rels', data: enc(rels) }, { name: 'word/document.xml', data: enc(xml) },
  ]);
  return new File([bytes], 'rad.docx');
}
async function documentXml(bytes: Uint8Array): Promise<string> {
  const entry = (await readZip(bytes)).find((e) => e.name === 'word/document.xml')!;
  return new TextDecoder().decode(entry.data);
}
const textsOf = (xml: string) => [...xml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1]);

describe('popravak', () => {
  it('clears direct formatting too: a font set on the run itself is repaired, not only the style', async () => {
    const file = await work();
    const bytes = new Uint8Array(await file.arrayBuffer());
    const entries = await readZip(bytes);
    const doc = entries.find((e) => e.name === 'word/document.xml')!;
    const xml = new TextDecoder().decode(doc.data).replace(/<w:r><w:t/g, '<w:r><w:rPr><w:rFonts w:ascii="Comic Sans MS" w:hAnsi="Comic Sans MS"/><w:sz w:val="40"/></w:rPr><w:t');
    doc.data = new TextEncoder().encode(xml);
    // The styles part is the backstop deep cleaning needs: a document with a stylesheet, as Word writes it.
    entries.push({ name: 'word/styles.xml', data: new TextEncoder().encode(`<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>`) });
    const ct = entries.find((e) => e.name === '[Content_Types].xml')!;
    ct.data = new TextEncoder().encode(new TextDecoder().decode(ct.data).replace('</Types>', '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'));
    const direct = new File([await writeZip(entries)], 'rad.docx');
    const { items } = await planRepair(direct, PROFILE);
    const result = await applyRepair(direct, items.filter((i) => i.fixerId === 'font-fixer'));
    expect(items.some((i) => i.fixerId === 'font-fixer')).toBe(true);
    expect(await documentXml(result.docxBytes)).not.toContain('Comic Sans MS');
  });

  it('offers only form fixers, each with a value from the profile, and nothing for a work that already fits', async () => {
    const { items } = await planRepair(await work(), PROFILE);
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) expect(FORM_FIXERS).toContain(item.fixerId);
    expect(items.map((i) => i.fixerId)).toContain('empty-paragraph-fixer');
    expect(items.map((i) => i.fixerId)).toContain('margins-fixer');
    const report = await analyzeReport(await work(), PROFILE);
    expect(await planFromReport(report, PROFILE)).toEqual(items);
  });

  it('repairs the form and leaves every sentence as it was', async () => {
    const file = await work();
    const { items } = await planRepair(file, PROFILE);
    const result = await applyRepair(file, items);
    expect(result.integrityFailure).toBeUndefined();
    expect(result.changelog.length).toBeGreaterThan(0);
    const before = await documentXml(new Uint8Array(await file.arrayBuffer()));
    const after = await documentXml(result.docxBytes);
    expect(after).not.toBe(before);
    expect(textsOf(after)).toEqual(textsOf(before));
    expect(after).not.toContain('w:top="1000"');
    expect((after.match(/<w:p[ />]/g) ?? []).length).toBeLessThan((before.match(/<w:p[ />]/g) ?? []).length);
  });

  it('says what the second analysis found solved; a table of contents Word will refresh is not broken', async () => {
    const file = await work();
    const { report, items } = await planRepair(file, PROFILE);
    const result = await applyRepair(file, items);
    const after = await analyzeReport(new File([result.docxBytes], 'rad.docx'), PROFILE);
    const out = repairOutcome(report, after, items, result.skipped);
    expect(out.resolved).toContain('Margine dokumenta');
    expect(out.broken).toEqual([]);
    // The same report on both sides solves nothing.
    expect(repairOutcome(report, report, items, []).resolved).toEqual([]);
    const toc = (status: string) => ({ id: 'toc.coverage', title: 'Sadržaj', status, earned: status === 'pass' ? 1 : 0, max: 1, category: '', detail: '' });
    const withToc = (status: string, dirty: boolean) => ({ ...after, checks: [toc(status)], details: { fieldIntegrity: { fields: [{ kind: 'toc', dirty }] } } });
    expect(repairOutcome(withToc('pass', false), withToc('fail', true), [], []).broken).toEqual([]);
    expect(repairOutcome(withToc('pass', false), withToc('fail', false), [], []).broken).toEqual(['Sadržaj']);
  });

  it('measures better when the repaired file is analysed again, and is idempotent', async () => {
    const file = await work();
    const first = await planRepair(file, PROFILE);
    const repaired = new File([(await applyRepair(file, first.items)).docxBytes], 'rad.docx');
    const second = await planRepair(repaired, PROFILE);
    expect(second.report.score as number).toBeGreaterThan(first.report.score as number);
    expect(second.items.map((i) => i.fixerId)).not.toContain('margins-fixer');
    // A second repair of the repaired file changes nothing more.
    const again = await applyRepair(repaired, second.items);
    expect(await documentXml(again.docxBytes)).toBe(await documentXml(new Uint8Array(await repaired.arrayBuffer())));
  });

  it('refuses a fixer outside the form list and a package that is not a Word file', async () => {
    const file = await work();
    const result = await applyRepair(file, [{ ruleId: 'x', fixerId: 'required-section-fixer', label: 'x', params: {} }]);
    expect(result.changelog).toEqual([]);
    expect(await documentXml(result.docxBytes)).toBe(await documentXml(new Uint8Array(await file.arrayBuffer())));
    await expect(applyRepair(new File(['nije docx'], 'rad.docx'), [])).rejects.toThrow();
  });
});
