// TABLICA-XLSX-CSV-UVOZ-WEB: builds small invented .xlsx files for the tests (no real data, no binary files in the repo).
export type FixtureSheet = { name: string; xml: string; hidden?: boolean };
export type FixtureBook = { sheets: FixtureSheet[]; strings?: string[]; styles?: string; date1904?: boolean; encrypted?: boolean; stored?: boolean; extra?: ZipPart[] };

const enc = new TextEncoder();

function crc32(bytes: Uint8Array): number {
  let crc = ~0;
  for (const b of bytes) {
    crc ^= b;
    for (let k = 0; k < 8; k += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

async function deflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export type ZipPart = { name: string; data: Uint8Array; method?: 0 | 8; flags?: number };

export async function zipOf(parts: ZipPart[]): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const part of parts) {
    const name = enc.encode(part.name);
    const method = part.method ?? 8;
    const body = method === 8 ? await deflateRaw(part.data) : part.data;
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, part.flags ?? 0, true);
    local.setUint16(8, method, true);
    local.setUint32(14, crc32(part.data), true);
    local.setUint32(18, body.byteLength, true);
    local.setUint32(22, part.data.byteLength, true);
    local.setUint16(26, name.byteLength, true);
    chunks.push(new Uint8Array(local.buffer), name, body);
    const dir = new DataView(new ArrayBuffer(46));
    dir.setUint32(0, 0x02014b50, true);
    dir.setUint16(4, 20, true);
    dir.setUint16(6, 20, true);
    dir.setUint16(8, part.flags ?? 0, true);
    dir.setUint16(10, method, true);
    dir.setUint32(16, crc32(part.data), true);
    dir.setUint32(20, body.byteLength, true);
    dir.setUint32(24, part.data.byteLength, true);
    dir.setUint16(28, name.byteLength, true);
    dir.setUint32(42, offset, true);
    central.push(new Uint8Array(dir.buffer), name);
    offset += 30 + name.byteLength + body.byteLength;
  }
  const size = central.reduce((n, c) => n + c.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, parts.length, true);
  end.setUint16(10, parts.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  const all = [...chunks, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((n, c) => n + c.byteLength, 0));
  let at = 0;
  for (const c of all) { out.set(c, at); at += c.byteLength; }
  return out;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function xlsxOf(book: FixtureBook): Promise<Uint8Array> {
  const parts: ZipPart[] = [];
  const text = (name: string, xml: string) => parts.push({ name, data: enc.encode(xml), flags: book.encrypted && name.startsWith("xl/worksheets") ? 1 : 0, method: book.stored ? 0 : 8 });
  text("[Content_Types].xml", `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>`);
  text("xl/workbook.xml", `<?xml version="1.0"?><workbook xmlns="x" xmlns:r="r"><workbookPr${book.date1904 ? ' date1904="1"' : ""}/><sheets>${
    book.sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}"${s.hidden ? ' state="hidden"' : ""} r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`);
  text("xl/_rels/workbook.xml.rels", `<?xml version="1.0"?><Relationships>${
    book.sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="t" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}</Relationships>`);
  if (book.strings) text("xl/sharedStrings.xml", `<?xml version="1.0"?><sst>${book.strings.map((s) => `<si><t xml:space="preserve">${esc(s)}</t></si>`).join("")}</sst>`);
  if (book.styles) text("xl/styles.xml", book.styles);
  book.sheets.forEach((s, i) => text(`xl/worksheets/sheet${i + 1}.xml`, `<?xml version="1.0"?><worksheet xmlns="x">${s.xml}</worksheet>`));
  return zipOf([...parts, ...(book.extra ?? [])]);
}

/** Styles: index 0 general, 1 a date (built-in 14), 2 a custom date-time, 3 a custom number "0.00". */
export const STYLES = `<?xml version="1.0"?><styleSheet><numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy\\ hh:mm"/><numFmt numFmtId="165" formatCode="0.00"/></numFmts><cellXfs count="4"><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/><xf numFmtId="165"/></cellXfs></styleSheet>`;
