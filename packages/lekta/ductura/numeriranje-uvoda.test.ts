import { describe, expect, it } from 'vitest';
import { planIntroNumbering } from '../src/repair/intro-numbering.ts';

// PRILAGODBE.patch: Lekta's NUMBER_ONLY read the dot after "str" in two ways, so a long run of "str." froze the check.
// Invented text only.
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const p = (text: string) => `<w:p><w:r><w:t>${text}</w:t></w:r></w:p>`;
const plan = (footer: string) => planIntroNumbering({
  documentXml: `<w:document ${NS}><w:body>${p('NASLOVNICA')}${p('Uvod')}${p('Tijelo')}<w:sectPr><w:footerReference w:type="default" r:id="rId1"/></w:sectPr></w:body></w:document>`,
  relsXml: '<Relationships><Relationship Id="rId1" Type="t" Target="footer1.xml"/></Relationships>',
  contentTypesXml: '<Types></Types>',
  settingsXml: undefined,
  headerFooterParts: { 'word/footer1.xml': `<w:ftr ${NS}><w:p><w:r><w:t>${footer}</w:t></w:r><w:r><w:instrText> PAGE </w:instrText></w:r></w:p></w:ftr>` },
  existingNames: ['word/footer1.xml'],
}, { align: 'right' }).status;

describe('numbering from the Introduction: the footer that holds only the page number', () => {
  it.each(['str.', 'Str. ', 'stranica', 'str', 'page', '- 1 / 10 -', 'str. od'])('takes "%s" as the number alone', (text) => {
    expect(plan(text)).toBe('ready');
  });

  it('keeps a footer with other text', () => {
    expect(plan('Ogledni Student str.')).toBe('blocked');
  });

  it('does not freeze on a long run of "str."', () => {
    const start = performance.now();
    expect(plan(`${'str.'.repeat(5000)}!`)).toBe('blocked');
    expect(performance.now() - start).toBeLessThan(1000);
  });
});
