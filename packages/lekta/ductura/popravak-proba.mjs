// Test helper (not used by the app): an invented .docx whose form is wrong (narrow margins, runs of empty paragraphs)
// and a reader of its document.xml, built with Lekta's own ZIP codec. The host's tests use it; see popravak.dom.test.ts.
import { readZip, writeZip } from '../src/repair/zip-codec.ts';

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
/** 1000 twips (1,76 cm) on every side, narrower than any faculty asks for. */
const MARGINS = ['top', 'right', 'bottom', 'left'].map((side) => `w:${side}="1000"`).join(' ');
const enc = (/** @type {string} */ s) => new TextEncoder().encode(s);

/**
 * @param {string[]} texts
 * @param {string} [name]
 */
export async function docxWithWrongForm(texts, name = 'rad.docx') {
  const p = (/** @type {string} */ t) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
  const body = texts.map((t, i) => `${p(t)}${i < texts.length - 1 ? '<w:p/><w:p/><w:p/>' : ''}`).join('');
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar ${MARGINS}/></w:sectPr></w:body></w:document>`;
  const ct = '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
  const rels = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
  const bytes = await writeZip([{ name: '[Content_Types].xml', data: enc(ct) }, { name: '_rels/.rels', data: enc(rels) }, { name: 'word/document.xml', data: enc(xml) }]);
  return new File([bytes], name);
}

/** @param {Uint8Array} bytes */
export async function documentXmlOf(bytes) {
  const entry = (await readZip(bytes)).find((e) => e.name === 'word/document.xml');
  return entry ? new TextDecoder().decode(entry.data) : '';
}
