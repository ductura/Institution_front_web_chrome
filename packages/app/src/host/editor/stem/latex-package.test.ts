// SLIKA-LATEX-IZVOZ-WEB: images in the LaTeX export, as files of a ZIP package. Only invented work and invented bytes.
import { describe, expect, it } from "vitest";

import type { CanonicalDocumentV4, NodeId } from "../../../../../editor-core/src/document/document/index.ts";
import type { AttachmentRead } from "../../../../../../src/client/work-attachments";
import { sha256Hex } from "../attachments/model";
import { buildTex, type TexCitations } from "./latex";
import { parseCslJson } from "../bibliography/import/literature-io-model";
import { parseBibtex, parseRis } from "../bibliography/student/import-refs";
import { buildLatexPackage, imageAttachmentIds, readWorkLanguage } from "./latex-export-menu";
import { buildStoredZip, crc32, MAX_ZIP_FILES } from "./latex-zip";
import { stemHr } from "./messages.hr";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}` as NodeId;
const t = (text: string) => ({ type: "text" as const, text, marks: [] });
const citations: TexCitations = { inText: () => "(x)", entry: (s) => s.title, order: (l) => l };
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);
const JPG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 9, 8, 7]);
const A1 = "11111111-1111-4111-8111-111111111111";
const A2 = "22222222-2222-4222-8222-222222222222";

async function fixture() {
  const s1 = (await sha256Hex(PNG))!;
  const s2 = (await sha256Hex(JPG))!;
  const doc: CanonicalDocumentV4 = {
    schemaVersion: 4,
    sources: [],
    nodes: [
      { type: "paragraph", id: id(1), children: [t("Vidi sliku "), { type: "crossReference", targetId: id(2) }, t(" i jednadžbu "), { type: "crossReference", targetId: id(5) }] },
      { type: "image", id: id(2), attachmentId: A1, attachmentSha256: s1, widthPercent: 60, align: "center", landscape: false, title: "Kompostište & vrt", source: "vlastiti crtež" },
      { type: "image", id: id(3), attachmentId: A2, attachmentSha256: s2, widthPercent: 100, align: "left", landscape: false, crop: { left: 10, right: 5, top: 0, bottom: 20 } },
      { type: "image", id: id(4), attachmentId: A1, attachmentSha256: s1, widthPercent: 40, align: "right", landscape: false },
      { type: "formula", id: id(5), tex: "E = mc^2" },
    ],
  };
  const read = async (a: string): Promise<AttachmentRead> => a === A1
    ? { kind: "ready", bytes: PNG, mediaType: "image/png", sha256: s1, pixelWidth: 2, pixelHeight: 2 }
    : { kind: "ready", bytes: JPG, mediaType: "image/jpeg", sha256: s2, pixelWidth: 2, pixelHeight: 2 };
  return { doc, read, s1, s2 };
}

function unzip(bytes: Uint8Array): Map<string, Uint8Array> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const end = bytes.length - 22;
  expect(v.getUint32(end, true)).toBe(0x06054b50);
  const count = v.getUint16(end + 10, true);
  const out = new Map<string, Uint8Array>();
  let at = v.getUint32(end + 16, true);
  for (let i = 0; i < count; i += 1) {
    const size = v.getUint32(at + 24, true);
    const nameLen = v.getUint16(at + 28, true);
    const offset = v.getUint32(at + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen));
    const from = offset + 30 + v.getUint16(offset + 26, true) + v.getUint16(offset + 28, true);
    const data = bytes.subarray(from, from + size);
    expect(crc32(data)).toBe(v.getUint32(at + 16, true));
    out.set(name, data);
    at += 46 + nameLen;
  }
  return out;
}
const bytesOfBlob = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

describe("buildTex with images", () => {
  it("includes the file, caption, label and a reference that resolves to the figure", async () => {
    const { doc } = await fixture();
    const tex = buildTex(doc, { title: "T", citations, images: new Map([[A1, { path: "slike/slika-1.png" }], [A2, { path: "slike/slika-2.jpg" }]]) });
    expect(tex).toContain("\\begin{figure}[htbp]\n\\centering\n\\includegraphics[width=.6\\textwidth]{slike/slika-1.png}\n\\caption{Kompostište \\& vrt}\\label{fig:" + id(2) + "}\n{\\small Izvor: vlastiti crtež}\n\\end{figure}");
    expect(tex).toContain("\\ref{fig:" + id(2) + "}");
    expect(tex).toContain("\\begin{equation}\\label{eq:" + id(5) + "}\nE = mc^2\n\\end{equation}");
    expect(tex).toContain("\\ref{eq:" + id(5) + "}");
    // The same attachment used twice is one file, aligned and sized by each use.
    expect(tex).toContain("\\raggedleft\n\\includegraphics[width=.4\\textwidth]{slike/slika-1.png}");
    expect(tex).not.toContain(stemHr.latex.imagePlaceholder);
  });
  it("crops through adjustbox, loaded only then, and gives a caption (and so a number) to a picture without a title", async () => {
    const { doc } = await fixture();
    const tex = buildTex(doc, { title: "T", citations, images: new Map([[A1, { path: "slike/slika-1.png" }], [A2, { path: "slike/slika-2.jpg" }]]) });
    expect(tex).toContain("\\adjustbox{trim={.1\\width .2\\height .05\\width 0\\height},clip,width=1\\textwidth}{\\includegraphics{slike/slika-2.jpg}}\n\\caption{}\\label{fig:" + id(3) + "}");
    expect(tex.indexOf("\\usepackage{adjustbox}")).toBeLessThan(tex.indexOf("\\begin{document}"));
    expect(tex.indexOf("\\usepackage{adjustbox}")).toBeGreaterThan(0);
    const plain = buildTex({ ...doc, nodes: doc.nodes.filter((n) => n.id !== id(3)) }, { title: "T", citations, images: new Map([[A1, { path: "slike/slika-1.png" }]]) });
    expect(plain).not.toContain("adjustbox");
  });
  it("keeps the note for a picture without a file", async () => {
    const { doc } = await fixture();
    expect(buildTex(doc, { title: "T", citations })).toContain(stemHr.latex.imagePlaceholder);
  });
  it("is the same bytes for the same work", async () => {
    const { doc } = await fixture();
    const images = new Map([[A1, { path: "slike/slika-1.png" }]]);
    expect(buildTex(doc, { title: "T", citations, images })).toBe(buildTex(doc, { title: "T", citations, images }));
  });
});

describe("buildLatexPackage", () => {
  it("gives rad.zip with rad.tex and each picture once, and the file the tex names", async () => {
    const { doc, read } = await fixture();
    expect(imageAttachmentIds(doc)).toEqual([A1, A2]);
    const built = await buildLatexPackage(doc, "Rad", citations, read);
    if (!built.ok) throw new Error(built.reason);
    expect(built).toMatchObject({ fileName: "rad.zip", images: 2 });
    const files = unzip(await bytesOfBlob(built.blob));
    expect([...files.keys()]).toEqual(["rad.tex", "slike/slika-1.png", "slike/slika-2.jpg"]);
    expect(files.get("slike/slika-1.png")).toEqual(PNG);
    expect(files.get("slike/slika-2.jpg")).toEqual(JPG);
    const tex = new TextDecoder().decode(files.get("rad.tex"));
    for (const name of ["slike/slika-1.png", "slike/slika-2.jpg"]) expect(tex).toContain(name);
    // Round trip: same work, same package.
    const again = await buildLatexPackage(doc, "Rad", citations, read);
    expect(again.ok && (await bytesOfBlob(again.blob))).toEqual(await bytesOfBlob(built.blob));
  });
  it("gives a plain rad.tex for a work without pictures", async () => {
    const { doc, read } = await fixture();
    const built = await buildLatexPackage({ ...doc, nodes: doc.nodes.filter((n) => n.type !== "image") }, "Rad", citations, read);
    expect(built).toMatchObject({ ok: true, fileName: "rad.tex", images: 0 });
  });
  it("is the same for a picture without an attachment: the note, no zip", async () => {
    const { doc, read } = await fixture();
    const bare: CanonicalDocumentV4 = { ...doc, nodes: [{ type: "image", id: id(2), widthPercent: 60, align: "center", landscape: false }] };
    const built = await buildLatexPackage(bare, "Rad", citations, read);
    expect(built).toMatchObject({ ok: true, fileName: "rad.tex" });
  });
  it("refuses, never drops a picture: unreadable, signed out, wrong bytes, wrong digest", async () => {
    const { doc, read, s1 } = await fixture();
    expect(await buildLatexPackage(doc, "", citations, async () => ({ kind: "notFound" }))).toEqual({ ok: false, reason: stemHr.latex.imageUnreadable });
    expect(await buildLatexPackage(doc, "", citations, async () => { throw new Error("net"); })).toEqual({ ok: false, reason: stemHr.latex.imageUnreadable });
    expect(await buildLatexPackage(doc, "", citations, async () => ({ kind: "signedOut" }))).toEqual({ ok: false, reason: stemHr.latex.imageSignedOut });
    // Bytes whose digest is not the work's (another picture under the same id).
    const swapped = async (a: string): Promise<AttachmentRead> => (a === A1 ? { kind: "ready", bytes: JPG, mediaType: "image/jpeg", sha256: (await sha256Hex(JPG))!, pixelWidth: null, pixelHeight: null } : read(a));
    expect(await buildLatexPackage(doc, "", citations, swapped)).toEqual({ ok: false, reason: stemHr.latex.imageMismatch });
    // A server that claims a digest the bytes do not have.
    const lying = async (a: string): Promise<AttachmentRead> => (a === A1 ? { kind: "ready", bytes: JPG, mediaType: "image/jpeg", sha256: s1, pixelWidth: null, pixelHeight: null } : read(a));
    expect(await buildLatexPackage(doc, "", citations, lying)).toEqual({ ok: false, reason: stemHr.latex.imageMismatch });
  });
  it("packs the author's blurred copy under the copy's own type, only when the answer says it is one", async () => {
    const { doc, read } = await fixture();
    const copy = async (a: string): Promise<AttachmentRead> => (a === A1 ? { kind: "ready", bytes: JPG, mediaType: "image/jpeg", sha256: (await sha256Hex(JPG))!, pixelWidth: 2, pixelHeight: 2, blurred: true } : read(a));
    const built = await buildLatexPackage(doc, "Rad", citations, copy);
    if (!built.ok) throw new Error(built.reason);
    expect([...unzip(await bytesOfBlob(built.blob)).keys()]).toEqual(["rad.tex", "slike/slika-1.jpg", "slike/slika-2.jpg"]);
    const lying = async (a: string): Promise<AttachmentRead> => (a === A1 ? { kind: "ready", bytes: JPG, mediaType: "image/jpeg", sha256: (await sha256Hex(PNG))!, pixelWidth: 2, pixelHeight: 2, blurred: true } : read(a));
    expect(await buildLatexPackage(doc, "Rad", citations, lying)).toEqual({ ok: false, reason: stemHr.latex.imageMismatch });
  });
});

describe("sources and language", () => {
  const source = {
    id: id(9), type: "chapter" as const, year: 2021, title: "Ogledno {poglavlje} \\ ~ and & 50%", bookTitle: "Ogledni zbornik",
    place: "Zagreb", publisher: "Ogledna naklada", editors: [{ kind: "person" as const, family: "Babić", given: "Lana" }],
    authors: [{ kind: "organization" as const, name: "Ogledni zavod and partneri" }],
  };
  const withSource = async () => {
    const { doc, read } = await fixture();
    return { read, doc: { ...doc, sources: [source], nodes: [{ type: "paragraph" as const, id: id(1), children: [t("Tekst")] }] } as unknown as CanonicalDocumentV4 };
  };

  it("packs the list of sources as .bib, RIS and CSL JSON that the import reads back", async () => {
    const { doc, read } = await withSource();
    const built = await buildLatexPackage(doc, "Rad", citations, read);
    if (!built.ok) throw new Error(built.reason);
    expect(built).toMatchObject({ fileName: "rad.zip", images: 0 });
    const files = unzip(await bytesOfBlob(built.blob));
    expect([...files.keys()]).toEqual(["rad.tex", "literatura.bib", "literatura.ris", "literatura.json"]);
    const text = (name: string) => new TextDecoder().decode(files.get(name));
    for (const records of [parseBibtex(text("literatura.bib")), parseRis(text("literatura.ris")), parseCslJson(text("literatura.json"))!]) {
      expect(records).toHaveLength(1);
      expect(records[0]).toMatchObject({ type: "chapter", year: 2021, bookTitle: "Ogledni zbornik" });
    }
    // The RIS preview drops braces (the server reads the file itself); BibTeX and CSL JSON keep every character.
    expect(parseRis(text("literatura.ris"))[0]!.title).toBe(source.title.replace(/[{}]/g, ""));
    // RIS cannot say that an author is an organization; BibTeX and CSL JSON can, and keep its "and".
    for (const records of [parseBibtex(text("literatura.bib")), parseCslJson(text("literatura.json"))!]) {
      expect(records[0]).toMatchObject({ title: source.title, authors: source.authors });
    }
  });

  it("gives babel the work's language as the main one and each marked language once", async () => {
    const { doc, read } = await withSource();
    const lang = (text: string, code: string) => ({ type: "text" as const, text, marks: [{ type: "lang" as const, lang: code }] });
    const marked: CanonicalDocumentV4 = { ...doc, sources: [], nodes: [{ type: "paragraph", id: id(1), children: [lang("Haus", "de"), lang("house", "en"), lang("Baum", "de"), lang("kuća", "hr"), lang("x", "zz")] }] };
    const hr = buildTex(marked, { title: "T", citations });
    expect(hr).toContain("\\usepackage[english,ngerman,croatian]{babel}");
    expect(hr).toContain("\\foreignlanguage{ngerman}{\\textit{Haus}}");
    expect(hr).toContain("\\textit{kuća}\\textit{x}");
    const built = await buildLatexPackage(marked, "T", citations, read, "en");
    if (!built.ok) throw new Error(built.reason);
    const en = await built.blob.text();
    expect(en).toContain("\\usepackage[croatian,ngerman,english]{babel}");
    expect(en).toContain("\\foreignlanguage{croatian}{\\textit{kuća}}");
    expect(en).toContain("\\textit{house}");
    expect(en).not.toContain("\\foreignlanguage{english}");
  });

  it("reads the language of this work only, and never guesses it", async () => {
    type Call = Parameters<typeof readWorkLanguage>[0];
    const answer = (status: number, body: unknown) => (async () => ({ ok: status === 200, status, body })) as unknown as Call;
    const works = { works: [{ assignmentId: "a", language: "hr" }, { assignmentId: "b", language: "en" }] };
    expect(await readWorkLanguage(answer(200, works), "b")).toBe("en");
    expect(await readWorkLanguage(answer(200, works), "tudji")).toBeNull();
    expect(await readWorkLanguage(answer(401, {}), "b")).toBeNull();
    expect(await readWorkLanguage(answer(200, { works: [] }), "b")).toBeNull();
    expect(await readWorkLanguage((async () => { throw new Error("net"); }) as unknown as Call, "b")).toBeNull();
  });
});

describe("buildStoredZip", () => {
  const f = (name: string) => ({ name, bytes: Uint8Array.from([1, 2]) });
  it("refuses bad names, duplicates, nothing and too many files", () => {
    expect(buildStoredZip([f("../x.tex")])).toEqual({ ok: false, reason: "name" });
    expect(buildStoredZip([f("/x.tex")])).toEqual({ ok: false, reason: "name" });
    expect(buildStoredZip([f("a.tex"), f("a.tex")])).toEqual({ ok: false, reason: "duplicate" });
    expect(buildStoredZip([])).toEqual({ ok: false, reason: "empty" });
    expect(buildStoredZip(Array.from({ length: MAX_ZIP_FILES + 1 }, (_, i) => f(`f${i}.png`)))).toEqual({ ok: false, reason: "too-many" });
  });
  it("matches the known CRC-32 of 123456789", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
});

it("draws a line around every cell of a table", () => {
  const nodes = [{ type: "table" as const, id: id(1), rows: [["Vrt", "Broj"], ["Prvi", "2"], ["Drugi", "3"]], header: true, stripes: false, landscape: false }];
  const tex = buildTex({ schemaVersion: 4, sources: [], nodes }, { title: "T", citations });
  const grid = /\\begin\{tabular\}\{(.*?)\}\n(.*?)\n\\end\{tabular\}/su.exec(tex)!;
  expect(grid[1]).toBe("|l|l|");
  expect(grid[2]!.split("\n").map((row) => row.endsWith("\\hline"))).toEqual([true, true, true, false, true]);
});

it("exports a rectangular merge once, keeps its side borders and escapes cells, caption and source", async () => {
  const doc: CanonicalDocumentV4 = { schemaVersion: 4, sources: [], nodes: [{
    type: "table", id: id(7), header: true, stripes: false, landscape: false,
    title: "A & B", source: "A_1", rows: [["A", "Grupa", "", "D"], ["1", "50% & #2", "", "4"], ["2", "", "", "\\end{table}"]],
    merges: [{ row: 0, column: 1, rowSpan: 1, columnSpan: 2 }, { row: 1, column: 1, rowSpan: 2, columnSpan: 2 }],
  }] };
  const out = await buildLatexPackage(doc, "T", citations, async () => ({ kind: "unavailable" }));
  if (!out.ok) throw new Error(out.reason);
  const tex = await out.blob.text();
  expect(tex).toContain("\\caption{A \\& B}\\label{tab:" + id(7) + "}");
  expect(tex).toContain("\\multicolumn{2}{l|}{\\textbf{Grupa}}");
  expect(tex).toContain("\\multicolumn{2}{l|}{\\multirow{2}{*}{50\\% \\& \\#2}}");
  expect(tex).toContain("\\cline{1-1}\\cline{4-4}");
  expect(tex).toContain("2 & \\multicolumn{2}{l|}{} & \\textbackslash{}end\\{table\\}");
  expect(tex).toContain("Izvor: A\\_1");
  expect(tex.match(/50/g)).toHaveLength(1);
  expect(tex).not.toContain("\\begin{longtable}");
});

it("keeps a long table outside floats and repeats just its standalone header", () => {
  const rows = [["Naziv", "Količina"], ...Array.from({ length: 80 }, (_, i) => ["Uzorak", String(i)])];
  const table = { type: "table" as const, id: id(8), header: true, stripes: false, landscape: false, rows };
  const tex = buildTex({ schemaVersion: 4, sources: [], nodes: [table] }, { title: "T", citations });
  expect(tex).toContain("\\usepackage{longtable}");
  expect(tex).toContain("\\begin{longtable}{|l|l|}");
  expect(tex).not.toContain("\\begin{table}");
  expect(tex).not.toContain("{multirow}");
  expect(tex.match(/\\textbf\{Naziv\}/g)).toHaveLength(2);
  expect(tex.match(/Uzorak/g)).toHaveLength(80);
  expect(tex).toContain("\\endhead");
  const joined = buildTex({ schemaVersion: 4, sources: [], nodes: [{ ...table,
    rows: [rows[0]!, ["", "0"], ...rows.slice(2)],
    merges: [{ row: 0, column: 0, rowSpan: 2, columnSpan: 1 }],
  }] }, { title: "T", citations });
  expect(joined).not.toContain("\\endhead");
  expect(joined).toContain("\\\\* \\cline{2-2}");
  expect(joined.match(/Naziv/g)).toHaveLength(1);
});
