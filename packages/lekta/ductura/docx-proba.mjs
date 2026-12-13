// Test helper (not used by the app): a minimal .docx whose document.xml holds these paragraphs, built with Lekta's own
// ZIP writer. The host's tests use it for invented works; see izvjestaj.dom.test.ts.
import { writeZip } from '../src/repair/zip-codec.ts';

/**
 * @param {string[]} paragraphs
 * @param {string} [name]
 */
export async function docxOf(paragraphs, name = 'rad.docx') {
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const body = paragraphs.map((p) => `<w:p><w:r><w:t xml:space="preserve">${p}</w:t></w:r></w:p>`).join('');
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body}<w:sectPr/></w:body></w:document>`;
  const bytes = await writeZip([{ name: 'word/document.xml', data: new TextEncoder().encode(xml) }]);
  return new File([bytes], name);
}
