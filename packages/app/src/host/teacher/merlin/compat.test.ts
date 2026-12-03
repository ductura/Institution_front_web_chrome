import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  CompatError, MAX_ENTRIES, MAX_ZIP_BYTES, buildFeedbackZip, readDestinations, writeStoredZip, type CompatErrorCode,
} from "./compat";

// All fixtures are synthetic: invented names and ids, bytes generated here.
const enc = new TextEncoder();
const bytes = (text: string) => enc.encode(text);
const PDF1 = bytes("%PDF-1.4\nsynthetic one\n%%EOF");
const PDF2 = bytes("%PDF-1.4\nsynthetic two\n%%EOF");
const DOCX = writeStoredZip([{ name: "word/document.xml", data: bytes("<w:document/>") }]);
const make = (...paths: string[]) => writeStoredZip(paths.map(name => ({ name, data: new Uint8Array([0]) })));
const FA = "Demo Anić_71001_assignsubmission_file";
const FB = "Demo Šimić_71003_assignsubmission_file";

/** Moodle-like archive: DEFLATE entries (method 8), UTF-8 flag set. Only names matter to the adapter. */
function deflateZip(names: string[]): Uint8Array {
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let pos = 0;
  for (const name of names) {
    const n = enc.encode(name);
    const raw = bytes("synthetic student file");
    const packed = new Uint8Array(deflateRawSync(raw));
    const local = new Uint8Array(30 + n.length + packed.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true); lv.setUint16(8, 8, true);
    lv.setUint32(18, packed.length, true); lv.setUint32(22, raw.length, true); lv.setUint16(26, n.length, true);
    local.set(n, 30); local.set(packed, 30 + n.length);
    const c = new Uint8Array(46 + n.length);
    const cv = new DataView(c.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true); cv.setUint16(10, 8, true);
    cv.setUint32(20, packed.length, true); cv.setUint32(24, raw.length, true); cv.setUint16(28, n.length, true); cv.setUint32(42, pos, true);
    c.set(n, 46);
    parts.push(local); central.push(c); pos += local.length;
  }
  const dirSize = central.reduce((a, c) => a + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, names.length, true); ev.setUint16(10, names.length, true);
  ev.setUint32(12, dirSize, true); ev.setUint32(16, pos, true);
  const all = [...parts, ...central, end];
  const out = new Uint8Array(all.reduce((a, p) => a + p.length, 0));
  let at = 0;
  for (const p of all) { out.set(p, at); at += p.length; }
  return out;
}
const TEMPLATE = deflateZip([`${FA}/rad.pdf`, `${FA}/prilog.txt`, `${FB}/rad.docx`]);
const one = { participantId: "71001", name: "povratna.pdf", data: PDF1 };
const two = { participantId: "71003", name: "povratna.pdf", data: PDF2 };
const code = (fn: () => unknown): CompatErrorCode | "none" => {
  try { fn(); } catch (e) { return e instanceof CompatError ? e.code : (() => { throw e; })(); }
  return "none";
};

describe("N-18 Merlin feedback adapter", () => {
  it("reads folders (with capitals and Croatian letters) from a DEFLATE ZIP", () => {
    expect(readDestinations(TEMPLATE)).toEqual([
      { id: "71001", folder: FA, label: "Demo Anić" },
      { id: "71003", folder: FB, label: "Demo Šimić" },
    ]);
  });
  it("reuses original folders, keeps bytes and is deterministic", () => {
    const files = [one, two, { participantId: "71001", name: "povratna.docx", data: DOCX }];
    const result = buildFeedbackZip(TEMPLATE, files);
    expect(result).toEqual(buildFeedbackZip(TEMPLATE, files));
    expect(readDestinations(result)).toEqual(readDestinations(TEMPLATE));
    expect(Buffer.from(result).includes(Buffer.from(PDF1))).toBe(true);
  });
  it("accepts a legacy folder suffix, a directory entry and equal names with different ids", () => {
    expect(readDestinations(make("Demo A_12_assignsubmission_file_/", "Demo A_12_assignsubmission_file_/w.pdf")))
      .toEqual([{ id: "12", folder: "Demo A_12_assignsubmission_file_", label: "Demo A" }]);
    expect(readDestinations(make("Demo A_12_assignsubmission_file/w.pdf", "Demo A_13_assignsubmission_file/w.pdf")).map(d => d.id)).toEqual(["12", "13"]);
  });
  it("rejects unknown participant", () => expect(code(() => buildFeedbackZip(TEMPLATE, [{ ...one, participantId: "71099" }]))).toBe("mapping"));
  it("rejects one id in several folders", () =>
    expect(code(() => readDestinations(make("Demo A_12_assignsubmission_file/a.pdf", "Demo B_12_assignsubmission_file/a.pdf")))).toBe("ambiguous"));
  it("rejects duplicate feedback names ignoring case", () =>
    expect(code(() => buildFeedbackZip(TEMPLATE, [one, { ...one, name: "POVRATNA.PDF" }]))).toBe("duplicate"));
  it("rejects duplicate archive entries", () =>
    expect(code(() => readDestinations(make("Demo A_12_assignsubmission_file/a.pdf", "Demo A_12_assignsubmission_file/a.pdf")))).toBe("duplicate"));
  it("rejects traversal in template paths and output names", () => {
    expect(code(() => readDestinations(make("Demo A_12_assignsubmission_file/../evil.pdf")))).toBe("path");
    expect(code(() => buildFeedbackZip(TEMPLATE, [{ ...one, name: "../povratna.pdf" }]))).toBe("file");
  });
  it("rejects flat or unknown template structure", () => expect(code(() => readDestinations(make("merlin-popis.csv")))).toBe("template"));
  it("rejects a mismatched local name, truncation and garbage", () => {
    const bad = make("Demo A_12_assignsubmission_file/a.pdf"); bad[30] = 88;
    expect(code(() => readDestinations(bad))).toBe("template");
    expect(code(() => readDestinations(TEMPLATE.subarray(0, TEMPLATE.length - 1)))).toBe("template");
    expect(code(() => readDestinations(new Uint8Array(10)))).toBe("template");
  });
  it("rejects invalid UTF-8 names", () => {
    const bad = make("Demo A_12_assignsubmission_file/a.pdf");
    const at = Buffer.from(bad).indexOf(Buffer.from("Demo A")) ; bad[at] = 0xff;
    const cd = Buffer.from(bad).lastIndexOf(Buffer.from("Demo A")); bad[cd] = 0xff;
    expect(code(() => readDestinations(bad))).toBe("template");
  });
  it("rejects ZIP64 markers, encryption flag and multi-disk archives", () => {
    const base = () => make("Demo A_12_assignsubmission_file/a.pdf");
    const central = (z: Uint8Array) => new DataView(z.buffer).getUint32(z.length - 6, true);
    const z64 = base(); new DataView(z64.buffer).setUint32(central(z64) + 20, 0xffffffff, true);
    expect(code(() => readDestinations(z64))).toBe("template");
    const enc1 = base(); new DataView(enc1.buffer).setUint16(central(enc1) + 8, 1, true);
    expect(code(() => readDestinations(enc1))).toBe("template");
    const disk = base(); new DataView(disk.buffer).setUint16(disk.length - 18, 1, true);
    expect(code(() => readDestinations(disk))).toBe("template");
  });
  it("rejects empty output, bad signatures, extensions and hidden names", () => {
    expect(code(() => buildFeedbackZip(TEMPLATE, []))).toBe("empty");
    expect(code(() => buildFeedbackZip(TEMPLATE, [{ ...one, data: new Uint8Array([1, 2, 3]) }]))).toBe("file");
    expect(code(() => buildFeedbackZip(TEMPLATE, [{ ...one, name: "povratna.docx" }]))).toBe("file");
    expect(code(() => buildFeedbackZip(TEMPLATE, [{ ...one, data: new Uint8Array(0) }]))).toBe("file");
    for (const name of ["povratna.exe", ".hidden.pdf", "~tmp.pdf", "\\x.pdf", "a\u0001.pdf"]) {
      expect(code(() => buildFeedbackZip(TEMPLATE, [{ ...one, name }]))).toBe("file");
    }
  });
  it("enforces byte and entry limits on input and output", () => {
    expect(code(() => writeStoredZip([{ name: "large.pdf", data: new Uint8Array(MAX_ZIP_BYTES) }]))).toBe("limit");
    expect(code(() => writeStoredZip(Array.from({ length: MAX_ENTRIES + 1 }, () => ({ name: "a", data: new Uint8Array(0) }))))).toBe("limit");
    expect(code(() => readDestinations(new Uint8Array(MAX_ZIP_BYTES + 1)))).toBe("limit");
  });
});
