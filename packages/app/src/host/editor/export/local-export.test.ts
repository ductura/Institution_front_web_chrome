import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { CanonicalDocumentV4, CanonicalDocumentV5, DocumentNodeV4 } from "../../../../../editor-core/src/document/document/index.ts";
import { validateDocumentV5 } from "../../../../../editor-core/src/document/document/validate-v4.ts";
import { orderedListNumbers, label } from "../../../../../editor-core/src/lists/numbering.ts";
import { sha256Hex } from "../attachments/model";
import { citationStyleOf, DEFAULT_STYLE_ID } from "../citation-styles/catalog";
import { buildTex } from "../stem/latex";
import { texCitationsOf } from "../stem/latex-export-menu";
import { readFormatRules } from "../format-check/format-rules-port";
import { facultyPageFormat } from "../page-format/page-format-of";
import { exportLocalDocx, exportLocalPrint, type LocalExportInput } from "./local-export";
import { readZip } from "./local-lekta.mjs";
import { listPlaces } from "./local-model";

// Node has no FileReader; this one reads as the browser's does.
beforeAll(() => {
  vi.stubGlobal("FileReader", class {
    result = "";
    error = null;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    readAsDataURL(blob: Blob) {
      void blob.arrayBuffer().then((bytes) => {
        this.result = `data:${blob.type};base64,${Buffer.from(bytes).toString("base64")}`;
        this.onload?.();
      });
    }
  });
});
afterAll(() => { vi.unstubAllGlobals(); });

// Every name, title and source here is sample data.
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const SOURCE = { id: id(900), type: "book", authors: [{ kind: "person", family: "Probić", given: "Ana" }], year: 2020, title: "Ogledna knjiga", place: "Zagreb", publisher: "Naklada Proba" };
const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
const text = (t: string, marks: unknown[] = []) => ({ type: "text", text: t, marks });
const item = (n: number, type: string, level?: number) => ({ type, id: id(n), children: [text(`stavka ${n}`)], ...(level ? { level } : {}) });

const docOf = (nodes: unknown[]): CanonicalDocumentV5 =>
  ({ schemaVersion: 5, nodes: nodes as DocumentNodeV4[], sources: [SOURCE] }) as unknown as CanonicalDocumentV5;

const requestOf = async (nodes: unknown[], extra: Partial<LocalExportInput> = {}): Promise<LocalExportInput> => ({
  doc: docOf(nodes),
  title: "Probni rad: č ć đ š ž",
  citations: texCitationsOf(citationStyleOf(DEFAULT_STYLE_ID)!, docOf(nodes).sources),
  read: async () => ({ kind: "ready", bytes: PNG, mediaType: "image/png", sha256: (await sha256Hex(PNG))!, pixelWidth: 200, pixelHeight: 100 }),
  ...extra,
});

/** Every tag closed in order, attributes quoted, and no bare `<` or `&` anywhere. */
function wellFormed(xml: string): boolean {
  const open: string[] = [];
  const rest = xml.replace(/^<\?xml[^>]*\?>/, "").replace(/<(\/?)([\w:.-]+)((?:\s+[\w:.-]+="[^"<]*")*)\s*(\/?)>/g, (_, closing, name, attributes, selfClosing) => {
    if (/&(?!(?:amp|lt|gt|quot);)/.test(attributes)) return "<";
    if (closing) return open.pop() === name ? "" : "<";
    if (!selfClosing) open.push(name);
    return "";
  });
  return open.length === 0 && !rest.includes("<") && !/&(?!(?:amp|lt|gt|quot);)/.test(rest);
}

async function parts(blob: Blob): Promise<Map<string, string>> {
  const entries = await readZip(new Uint8Array(await blob.arrayBuffer()));
  return new Map(entries.map((e) => [e.name, new TextDecoder().decode(e.data)]));
}

async function docxOf(nodes: unknown[], extra: Partial<LocalExportInput> = {}) {
  const out = await exportLocalDocx(await requestOf(nodes, extra));
  if (!out.ok) throw new Error(out.reason);
  const files = await parts(out.blob);
  for (const [name, xml] of files) {
    if (!name.endsWith(".xml") && !name.endsWith(".rels")) continue;
    expect(wellFormed(xml), name).toBe(true);
  }
  return { out, files, body: files.get("word/document.xml")! };
}

const picture = async (n: number) => ({ type: "image", id: id(n), widthPercent: 50, align: "center", landscape: false, attachmentId: id(500), attachmentSha256: (await sha256Hex(PNG))!, title: "Shema" });

const work = async () => [
  { type: "heading", id: id(1), level: 1, children: [text("Uvod")] },
  { type: "paragraph", id: id(2), children: [
    text("Masno ", ["bold"]), text("<x & \"y\"> { } \\ ~"), { type: "citation", sourceId: SOURCE.id, locator: "12" },
    { type: "footnote", text: "Bilješka & dodatak" }, { type: "crossReference", targetId: id(3) },
    text("veza", [{ href: "https://primjer.test/a?b=1&c=2", type: "link" }]),
  ] },
  { type: "table", id: id(3), rows: [["A", "B"], ["spojeno", ""]], header: true, stripes: false, landscape: true, merges: [{ row: 1, column: 0, rowSpan: 1, columnSpan: 2 }], title: "Podaci", source: "ogledni podaci" },
  { type: "codeBlock", id: id(4), children: [text("x = 1\n\ty = 2")], language: "python" },
  { type: "formula", id: id(5), tex: "a^2 < b" },
  await picture(6),
];

describe("LM-E1-WEB local .docx", () => {
  it("shares the owner's suggested name with browser print, even without a faculty cover", async () => {
    const request = await requestOf([item(1, "paragraph")], { owner: { author: "Ana Anić", year: 2027, workType: "essay" } });
    const stem = "Ana-Anić_2027_esej_Probni-rad-č-ć-đ-š-ž";
    expect(await exportLocalDocx(request)).toMatchObject({ ok: true, fileName: stem + ".docx" });
    expect(await exportLocalPrint(request)).toMatchObject({ ok: true, html: expect.stringContaining(`<title>${stem}</title>`) });
  });

  it("has a check that notices broken XML", () => {
    expect(wellFormed('<a x="1"><b/>t &amp; u</a>')).toBe(true);
    for (const broken of ["<a><b></a></b>", "<a>x < y</a>", "<a>x & y</a>", '<a x=1></a>', "<a>"]) expect(wellFormed(broken), broken).toBe(false);
  });

  it("writes the work with its footnote, citation, bibliography, table, link and picture", async () => {
    const nodes = await work();
    expect(validateDocumentV5(docOf(nodes))).toMatchObject({ ok: true });
    const { out, files, body } = await docxOf(nodes);
    expect(out.fileName).toBe("rad.docx");
    expect(body).toContain("&lt;x &amp; &quot;y&quot;&gt; { } \\ ~");
    expect(body).toContain('<w:pStyle w:val="Heading1"/>');
    expect(body).toContain("Probić");
    expect(body).toContain("Literatura");
    expect(body).toContain("Ogledna knjiga");
    expect(body).toContain("Tablica 1");
    expect(body).toContain('<w:gridSpan w:val="2"/>');
    expect(body).toContain('w:orient="landscape"');
    expect(body).toContain(" SEQ Slika ");
    expect(body).toContain("<w:br/>");
    expect(files.get("word/footnotes.xml")).toContain("Bilješka &amp; dodatak");
    expect(files.get("word/_rels/document.xml.rels")).toContain('Target="https://primjer.test/a?b=1&amp;c=2" TargetMode="External"');
    expect(files.has("word/media/slika-1.png")).toBe(true);
    expect(out.notes).toEqual(["formula-as-tex"]);
  });

  it("puts the titles where the faculty wants them, the source last, and the word \"Izvor:\" once", async () => {
    const nodes = [
      { type: "table", id: id(3), rows: [["A"]], header: false, stripes: false, landscape: false, title: "Podaci", source: "Izvor: zbirka" },
      { type: "image", id: id(4), widthPercent: 100, align: "center", landscape: false, attachmentId: id(9), attachmentSha256: (await sha256Hex(PNG))!, title: "Prikaz", source: "zbirka" },
    ];
    const orderOf = async (captions?: LocalExportInput["captions"]) => {
      const { body } = await docxOf(nodes, { captions });
      const print = await exportLocalPrint(await requestOf(nodes, { captions }));
      if (!print.ok) throw new Error(print.reason);
      const order = (text: string) => [...text.matchAll(/<w:tbl>|<table>|<w:drawing>|<img |Podaci|Prikaz(?=<\/)|Izvor: zbirka/gu)].map(([part]) => part);
      expect(body + print.html).not.toMatch(/Izvor: Izvor:/u);
      return [order(body), order(print.html)];
    };
    expect(await orderOf()).toEqual([
      ["Podaci", "<w:tbl>", "Izvor: zbirka", "<w:drawing>", "Prikaz", "Izvor: zbirka"], ["Podaci", "<table>", "Izvor: zbirka", "<img ", "Prikaz", "Izvor: zbirka"]]);
    expect(await orderOf({ table: "below", figure: "above", tableLines: "grid" })).toEqual([
      ["<w:tbl>", "Podaci", "Izvor: zbirka", "Prikaz", "<w:drawing>", "Izvor: zbirka"], ["<table>", "Podaci", "Izvor: zbirka", "Prikaz", "<img ", "Izvor: zbirka"]]);
  });

  // The usual table has a line around every cell; some faculties ask for three: above, under the heading row and below.
  it.each([["grid", ["top", "left", "bottom", "right", "insideH", "insideV"], [[], []]], ["three", ["top", "bottom"], [["bottom", "bottom"], []]]] as const)(
    "draws the lines of a table as the faculty wants them (%s), in the file and on the printed page", async (tableLines, around, own) => {
      const extra = { captions: { table: "above", figure: "below", tableLines } } as const;
      const { body } = await docxOf(await work(), extra);
      const borders = /<w:tblBorders>(.*?)<\/w:tblBorders>/.exec(body)![1]!;
      expect([...borders.matchAll(/<w:(\w+) /g)].map((m) => m[1])).toEqual(around);
      const rows = [...body.matchAll(/<w:tr>.*?<\/w:tr>/g)].map(([row]) => [...row.matchAll(/<w:tcBorders><w:(\w+) [^>]*\/><\/w:tcBorders>/g)].map((m) => m[1]));
      expect(rows).toEqual(own);

      const out = await exportLocalPrint(await requestOf(await work(), extra));
      if (!out.ok) throw new Error(out.reason);
      expect(out.html).toContain("border:solid #000;border-width:1px 0}");
      expect(out.html).toContain("vertical-align:top}");
      expect(out.html.includes("th{border-bottom:1px solid #000}")).toBe(tableLines === "three");
      expect(out.html.includes("th,td{border:1px solid #000}")).toBe(tableLines === "grid");
    });

  // One answer of the server decides for both: the sheet reads its lines from `captions` of the page, and so does the file.
  it.each([["three", "three"], ["grid", "grid"], [undefined, "grid"]] as const)("the sheet and the file draw the same lines from one answer (%s)", async (sent, lines) => {
    const answer = {
      wordMin: null, wordMax: null, minSources: 0, requiredSections: ["Uvod"], citationStyle: "fpzg", font: null, size: null, spacing: null,
      facultyRules: { profileId: "primjer", packageVersion: "1.0.0", citationStyle: null, rules: [], ...(sent && { tableLines: sent }) },
    };
    const captions = facultyPageFormat(await readFormatRules("a-1", async () => ({ ok: true, body: answer })))?.captions;
    expect(captions?.tableLines).toBe(lines);
    const { body } = await docxOf(await work(), { captions });
    expect(/<w:tblBorders>.*?<w:insideV .*?<\/w:tblBorders>/.test(body)).toBe(lines === "grid");
    const print = await exportLocalPrint(await requestOf(await work(), { captions }));
    if (!print.ok) throw new Error(print.reason);
    expect(print.html.includes("th,td{border:1px solid #000}")).toBe(lines === "grid");
  });

  // The same rule as in the exports of the server (DAN-1678).
  describe("the title of the list of sources", () => {
    const heading = (n: number, title: string) => ({ type: "heading", id: id(n), level: 1, children: [text(title)] });
    const note = { type: "footnote", text: "Ogledna bilješka" };
    const cited = { type: "paragraph", id: id(50), children: [text("Tvrdnja "), { type: "citation", sourceId: SOURCE.id }, note] };
    const titlesOf = async (nodes: unknown[]) => {
      const out = await exportLocalPrint(await requestOf(nodes));
      if (!out.ok) throw new Error(out.reason);
      const { body } = await docxOf(nodes);
      return [body, out.html].map((file) => file.replace(/<title>.*?<\/title>/s, "").match(/literatura|popis\s+literature|bibliografija/giu)?.length ?? 0);
    };

    it("is the student's own when the work ends with that chapter", async () => {
      for (const own of ["Literatura", " LITERATURA ", "Popis  literature", "Bibliografija"])
        expect(await titlesOf([cited, heading(51, own)]), own).toEqual([1, 1]);
    });

    it("is added when the work has none, or has another chapter after it", async () => {
      expect(await titlesOf([cited])).toEqual([1, 1]);
      expect(await titlesOf([cited, heading(51, "Literatura"), heading(52, "Prilozi")])).toEqual([2, 2]);
    });

    it("keeps the list right under the student's title on the print page", async () => {
      const out = await exportLocalPrint(await requestOf([cited, heading(51, "Literatura")]));
      if (!out.ok) throw new Error(out.reason);
      expect(out.html.indexOf('class="literature"')).toBeLessThan(out.html.indexOf('class="footnotes"'));
    });
  });

  describe("a table over the pages", () => {
    const table = (extra: object = {}) => ({ type: "table", id: id(3), rows: [["A", "B"], ["1", "2"], ["3", "4"], ["5", "6"]], header: true, stripes: false, landscape: false, ...extra });
    const htmlOf = async (extra?: object) => {
      const out = await exportLocalPrint(await requestOf([table(extra)]));
      if (!out.ok) throw new Error(out.reason);
      return out.html;
    };

    it("keeps every row whole in the Word file and on the print page", async () => {
      const rows = (await docxOf([table()])).body.match(/<w:tr>.*?<\/w:tr>/gs)!;
      expect(rows).toHaveLength(4);
      // Keep the lines of the first row and the first body row below a repeating heading together.
      expect(rows.map((row) => row.includes("<w:cantSplit/>"))).toEqual([false, false, true, true]);
      expect(rows.map((row) => row.split("<w:keepLines/>").length - 1)).toEqual([2, 2, 0, 0]);
      expect(rows.filter((row) => row.includes("<w:tblHeader/>"))).toEqual([rows[0]]);
      expect(await htmlOf()).toContain("tr{break-inside:avoid}");
    });

    it("allows a split when v5 column widths or minimum row heights leave too little room", async () => {
      const narrow = table({ widthPercent: 50, columnWidths: [20, 180],
        rows: [["A", "B"], ["1", "2"], ["W".repeat(90), "3"], ["4", "5"]] });
      const tall = table({ rowHeights: [400, 0, 400, 0] });
      for (const node of [narrow, tall]) {
        expect(validateDocumentV5(docOf([node]))).toMatchObject({ ok: true });
        const { body } = await docxOf([node]);
        expect(body).not.toContain("<w:cantSplit/>");
      }
      const printed = await htmlOf({ widthPercent: 50, columnWidths: [20, 180] });
      expect(printed).toContain("</colgroup><thead>");
    });

    // The same file stands in ductura/Institution_server; a change goes to both, with the same number.
    const file = readFileSync(new URL("table-rows.examples.json", import.meta.url));
    const { examples } = JSON.parse(file.toString("utf8")) as { readonly examples: readonly {
      readonly name: string; readonly header: boolean; readonly landscape: boolean; readonly merges?: object[];
      readonly rows: readonly (readonly [word: string, times: number, sign: string])[][];
      readonly whole: readonly boolean[]; readonly headingRepeated: boolean;
    }[] };

    it.each(examples)("loses no text to a mark in the Word file, by the shared example: $name", async ({ header, landscape, merges, rows, whole, headingRepeated }) => {
      const filled = rows.map((row) => row.map(([word, times, sign]) => Array<string>(times).fill(word).join(sign)));
      const written = (await docxOf([table({ header, landscape, rows: filled, ...(merges ? { merges } : {}) })])).body.match(/<w:tr>.*?<\/w:tr>/gs)!;
      // The local exporter protects the first body row with keepLines instead (LibreOffice).
      expect(written.map((row) => row.includes("<w:cantSplit/>"))).toEqual(whole.map((flag, r) => flag && !(headingRepeated && r === 1)));
      expect(written.map((row) => row.includes("<w:tblHeader/>"))).toEqual(whole.map((_, r) => headingRepeated && r === 0));
    });

    it("has the same examples as the server", () => {
      expect(createHash("sha256").update(file).digest("hex")).toBe("866c17dfc2fd7de7d8b3371223dcd6c578341e090f35b1d9018e2fe708f41e59");
    });

    it("prints the heading row on every page, unless a merged area ties it to the next row", async () => {
      expect(await htmlOf()).toContain("<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td>");
      const tied = { rows: [["A", "B"], ["", "2"], ["3", "4"]], merges: [{ row: 0, column: 0, rowSpan: 2, columnSpan: 1 }] };
      expect(await htmlOf(tied)).toContain("<table><tbody><tr>");
      expect(await htmlOf({ header: false })).toContain("<table><tbody><tr><td>A</td>");
    });

    it("stripes the same rows in both, every second one under the heading", async () => {
      for (const [header, striped] of [[true, ["3"]], [false, ["1", "5"]]] as const) {
        const extra = { header, stripes: true };
        const print = [...(await htmlOf(extra)).matchAll(/<tr><td style="background:#f2f2f2">(\d)/g)].map((m) => m[1]);
        const word = (await docxOf([table(extra)])).body.match(/<w:tr>.*?<\/w:tr>/gs)!.filter((row) => row.includes('w:fill="F2F2F2"')).map((row) => />(\d)<\/w:t>/.exec(row)![1]);
        expect([print, word]).toEqual([striped, striped]);
      }
    });
  });

  it("gives the same bytes for the same work", async () => {
    const once = (await docxOf(await work())).out.blob;
    const twice = (await docxOf(await work())).out.blob;
    expect(new Uint8Array(await once.arrayBuffer())).toEqual(new Uint8Array(await twice.arrayBuffer()));
  });

  it("writes a term bold and its description indented, in Word and on the page (§2.21)", async () => {
    const line = (n: number, definition: string, indent?: number) =>
      ({ type: "paragraph", id: id(n), definition, ...(indent && { indent }), children: [{ type: "text", text: `Red ${n}`, marks: [] }] });
    const nodes = [line(1, "term"), line(2, "description"), line(3, "description", 1)];
    expect(validateDocumentV5(docOf(nodes))).toMatchObject({ ok: true });
    const { body, files } = await docxOf(nodes);
    expect(body).toContain('<w:pStyle w:val="DefinitionTerm"/>');
    expect(body.split('<w:pStyle w:val="DefinitionDescription"/>')).toHaveLength(3);
    // One step of the student's own indent stands on the two of a description.
    expect(body).toContain(`w:left="${3 * 360}"`);
    expect(files.get("word/styles.xml")).toContain('w:styleId="DefinitionTerm"');
    expect(files.get("word/styles.xml")).toContain('w:styleId="DefinitionDescription"');
    const print = await exportLocalPrint(await requestOf(nodes));
    if (!print.ok) throw new Error(print.reason);
    expect(print.html).toContain("break-after:avoid");
    expect(print.html).toContain("padding-left");
  });

  it("numbers lists as the editor does, restarting where the editor restarts", async () => {
    const nodes = [
      item(1, "orderedItem"), item(2, "orderedItem", 1), item(3, "orderedItem"), item(4, "bulletItem"), item(5, "orderedItem"),
      { type: "paragraph", id: id(6), children: [] }, item(7, "orderedItem"),
      item(8, "orderedItem", 1), item(9, "bulletItem", 1), item(10, "orderedItem", 1), item(11, "orderedItem"),
      // Down to the ninth level, and back up (contract v5 §2.3).
      item(12, "orderedItem", 3), item(13, "orderedItem", 8), item(14, "orderedItem", 8), item(15, "bulletItem", 5), item(16, "orderedItem", 3),
    ];
    const places = listPlaces(docOf(nodes));
    expect(places.map((p) => (p?.ordered ? label(p.number, p.level) : null))).toEqual(orderedListNumbers(nodes as { type: string }[], { levels: true }));

    // What Word would draw from the file: the num's start override, counted on, deeper levels restarting.
    const { files, body } = await docxOf(nodes);
    const starts = new Map([...files.get("word/numbering.xml")!.matchAll(/<w:num w:numId="(\d+)">(.*?)<\/w:num>/g)].map(([, num, inside]) =>
      [num!, [...inside!.matchAll(/<w:startOverride w:val="(\d+)"\/>/g)].map((s) => Number(s[1]))]));
    const counters = new Map<string, (number | undefined)[]>();
    const drawn = [...body.matchAll(/<w:ilvl w:val="(\d)"\/><w:numId w:val="(\d+)"\/>/g)].map(([, lvl, num]) => {
      if (num === "1") return null;
      const level = Number(lvl);
      const used = counters.get(num!) ?? [];
      counters.set(num!, used);
      used[level] = used[level] === undefined ? starts.get(num!)![level]! : used[level]! + 1;
      used.length = level + 1;
      return label(used[level]!, level);
    });
    expect(drawn).toEqual(places.filter(Boolean).map((p) => (p!.ordered ? label(p!.number, p!.level) : null)));
  });

  it("takes the title page from Lekta's faculty template and says which fields are missing", async () => {
    const { out, body, files } = await docxOf([{ type: "paragraph", id: id(1), children: [] }], {
      titlePage: { unitId: "fpzg", level: "graduate", fields: { author: "Ogledna Studentica", place: "Zagreb", year: "2026" } },
    });
    expect(out.titlePage?.provenance).not.toBe("generic");
    expect(out.titlePage?.missing.length).toBeGreaterThan(0);
    expect(body).toContain("Ogledna Studentica");
    expect(body).toContain("<w:titlePg/>");
    expect(body).toMatch(/<w:pgMar w:top="\d+" w:right="\d+" w:bottom="\d+" w:left="\d+" /);
    expect(body).toContain('<w:br w:type="page"/>');
    expect(files.get("word/footer1.xml")).toContain(" PAGE ");
  });

  it("cuts a cropped picture the same way in the file and on the printed page", async () => {
    const nodes = [{ ...(await picture(1)), crop: { left: 10, right: 40, top: 20, bottom: 0 } }];
    const { body } = await docxOf(nodes);
    expect(body).toContain('<a:srcRect l="10000" t="20000" r="40000" b="0"/>');
    const out = await exportLocalPrint(await requestOf(nodes));
    if (!out.ok) throw new Error(out.reason);
    // Half the width and four fifths of the height of a 200 x 100 picture stay.
    expect(out.html).toContain("aspect-ratio:100/80");
    expect(out.html).toContain("width:200%;margin-left:-20%;margin-top:-20%");
    expect(out.html).not.toContain("object-view-box");
  });

  it("refuses instead of leaving something out", async () => {
    const nodes = [await picture(1)];
    for (const [read, reason] of [
      [async () => ({ kind: "notFound" as const }), "image"],
      [async () => ({ kind: "signedOut" as const }), "signed-out"],
      [async () => { throw new Error("offline"); }, "image"],
      [async () => ({ kind: "ready" as const, bytes: new Uint8Array([1]), mediaType: "image/png" as const, sha256: (await sha256Hex(PNG))!, pixelWidth: 1, pixelHeight: 1 }), "image"],
    ] as const) {
      expect(await exportLocalDocx(await requestOf(nodes, { read }))).toEqual({ ok: false, reason });
      expect(await exportLocalPrint(await requestOf(nodes, { read }))).toEqual({ ok: false, reason });
    }
    expect(await exportLocalDocx(await requestOf([{ type: "video", id: id(1) }]))).toEqual({ ok: false, reason: "unsupported" });
    expect(await exportLocalPrint(await requestOf([{ type: "video", id: id(1) }]))).toEqual({ ok: false, reason: "unsupported" });
  });

  it("takes the author's blurred copy, whose hash is not the one the work records, only when the answer says so", async () => {
    const nodes = [await picture(1)];
    const copy = new Uint8Array([...PNG, 4]);
    const answer = { kind: "ready" as const, bytes: copy, mediaType: "image/png" as const, sha256: (await sha256Hex(copy))!, pixelWidth: 20, pixelHeight: 10 };
    const blurred = await requestOf(nodes, { read: async () => ({ ...answer, blurred: true as const }) });
    expect((await exportLocalDocx(blurred)).ok).toBe(true);
    expect((await exportLocalPrint(blurred)).ok).toBe(true);
    const other = await requestOf(nodes, { read: async () => answer });
    expect(await exportLocalDocx(other)).toEqual({ ok: false, reason: "image" });
    // A copy is still checked against its own hash.
    const lying = await requestOf(nodes, { read: async () => ({ ...answer, sha256: (await sha256Hex(PNG))!, blurred: true as const }) });
    expect(await exportLocalDocx(lying)).toEqual({ ok: false, reason: "image" });
  });

  it("marks a broken reference and citation in the file and reports them", async () => {
    const { out, body } = await docxOf([{ type: "paragraph", id: id(1), children: [{ type: "crossReference", targetId: id(99) }, { type: "citation", sourceId: id(98) }] }]);
    expect(body).toContain("[referenca?]");
    expect(body).toContain("[?]");
    expect(out.notes).toEqual(["broken-citation", "broken-reference"]);
  });
});

it("keeps the source a work is cited from (\"cit. prema\") in Word, print and LaTeX", async () => {
  const nodes = [{ type: "paragraph", id: id(1), children: [{ type: "citation", sourceId: SOURCE.id, locator: "12", via: "Horvat, 1973" }] }];
  const shown = "(Horvat, 1973, cit. prema Probić, 2020: 12)";
  const { body } = await docxOf(nodes);
  expect(body).toContain(shown);
  const request = await requestOf(nodes);
  const print = await exportLocalPrint(request);
  if (!print.ok) throw new Error(print.reason);
  expect(print.html).toContain(shown);
  expect(buildTex(request.doc as CanonicalDocumentV4, { title: "T", citations: request.citations })).toContain(shown);
});

it("writes citations that touch as one bracket, with the semicolon right after the first, in every file", async () => {
  const cite = (locator?: string) => ({ type: "citation", sourceId: SOURCE.id, ...(locator ? { locator } : {}) });
  const nodes = [{ type: "paragraph", id: id(60), children: [text("Spojeno "), cite("3"), cite("5"), text(", zasebno "), cite("7"), text(" "), cite("9")] }];
  const shape = /^Spojeno \([^();]*3; [^();]*5\), zasebno \([^();]*7\) \([^();]*9\)/u;
  const { body } = await docxOf(nodes);
  expect([...body.matchAll(/<w:t [^>]*>([^<]*)<\/w:t>/gu)].map((m) => m[1]).join("")).toMatch(shape);
  const print = await exportLocalPrint(await requestOf(nodes));
  expect(/<p>(Spojeno .*?)<\/p>/u.exec(print.ok ? print.html : "")?.[1]).toMatch(shape);
  const request = await requestOf(nodes);
  const tex = buildTex(request.doc as CanonicalDocumentV4, { title: "T", citations: request.citations });
  // What a reader of the typeset page sees: \navod shows its second argument.
  const read = tex.replace(/\\navod\{[^{}]*\}\{([^{}]*)\}/gu, "$1");
  expect(read.split("\n").find((line) => line.startsWith("Spojeno"))).toMatch(shape);
});

describe("LM-E1-WEB print page", () => {
  it("holds the whole work, escaped, with no script and nothing loaded from outside", async () => {
    const out = await exportLocalPrint(await requestOf([...(await work()), item(20, "orderedItem"), item(21, "bulletItem", 1), item(22, "orderedItem")], {
      titlePage: { unitId: null, level: "seminar", fields: { author: "Ogledna Studentica" } },
    }));
    if (!out.ok) throw new Error(out.reason);
    expect(out.titlePage?.provenance).toBe("generic");
    expect(out.html).toContain("&lt;x &amp; &quot;y&quot;&gt;");
    expect(out.html).toContain("Ogledna Studentica");
    expect(out.html).toContain("Ogledna knjiga");
    expect(out.html).toContain("data:image/png;base64,");
    expect(out.html).toContain('<div class="wide"><p class="caption">Tablica 1. Podaci</p>');
    expect(out.html).toContain('<ol><li value="1">stavka 20<ul><li>stavka 21</li></ul></li><li value="2">stavka 22</li></ol>');
    expect(out.html).toContain("default-src 'none'");
    expect(out.html).not.toMatch(/<script|<link/);
  });

  it("steps in as far as the Word file does, for a paragraph and for every list level", async () => {
    const nodes = [
      ...[1, 2, 3, 4, 5].map((indent) => ({ type: "paragraph", id: id(indent), children: [text("Uvučeno.")], indent })),
      ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map((level) => item(20 + level, "orderedItem", level)),
    ];
    // 360 twips, a quarter of an inch: the server's step too (server/downloads/export/docx.ts, numbering-v5.ts).
    const { body, files } = await docxOf(nodes);
    expect([...body.matchAll(/<w:ind w:left="(\d+)"/g)].map(([, left]) => Number(left))).toEqual([360, 720, 1080, 1440, 1800]);
    const levels = [...files.get("word/numbering.xml")!.matchAll(/<w:ind w:left="(\d+)" w:hanging="283"/g)].map(([, left]) => Number(left));
    const steps = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((level) => 567 + 360 * level);
    expect(levels).toEqual([...steps, ...steps]);

    const out = await exportLocalPrint(await requestOf(nodes));
    if (!out.ok) throw new Error(out.reason);
    expect([...out.html.matchAll(/margin-left:([\d.]+)cm">Uvu/g)].map(([, cm]) => Math.round((Number(cm) / 2.54) * 1440))).toEqual([360, 720, 1080, 1440, 1800]);
    expect(out.html).toContain("li ol,li ul{padding-left:0.635cm}");
    expect(out.html).toContain("}li ol{list-style-type:letters}");
  });
});

it("preserves the shared v5 fixture and actual table appearance in local DOCX and print", async () => {
  const doc = JSON.parse(readFileSync(new URL("../../../../../editor-core/src/document/document/v5-release-document.json", import.meta.url), "utf8")) as CanonicalDocumentV5;
  expect(validateDocumentV5(doc)).toMatchObject({ ok: true });
  const { body } = await docxOf(doc.nodes, { doc });
  const table = body.slice(body.indexOf("<w:tbl>"), body.indexOf("</w:tbl>"));
  const grid = [...table.matchAll(/<w:gridCol w:w="(\d+)"\/>/gu)].map(([, width]) => Number(width));
  expect(grid).toHaveLength(2);
  expect(grid[1]! / grid[0]!).toBeCloseTo(4, 2);
  expect(table).toContain('<w:jc w:val="center"/>');
  expect(table).toContain('<w:trHeight w:val="480" w:hRule="atLeast"/>');
  expect(table).toContain('<w:jc w:val="right"/>');
  const plain = { ...doc, nodes: doc.nodes.map((node) => {
    if (node.type !== "table") return node;
    const { widthPercent: _width, align: _align, rowHeights: _heights, columnAligns: _aligns, ...rest } = node;
    return rest;
  }) };
  const full = (await docxOf(plain.nodes, { doc: plain })).body;
  const width = (xml: string) => Number(/<w:tblW w:w="(\d+)"/u.exec(xml)?.[1]);
  expect(width(table)).toBeCloseTo(width(full) * 0.6, 0);
  const fixed = '</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr>';
  expect(table).toContain(fixed);
  expect(full).toContain(fixed);
  const loose = { ...plain, nodes: plain.nodes.map((node) => {
    if (node.type !== "table") return node;
    const { columnWidths: _columns, ...rest } = node;
    return rest;
  }) };
  expect((await docxOf(loose.nodes, { doc: loose })).body).not.toContain("<w:tblLayout");

  const print = await exportLocalPrint(await requestOf(doc.nodes, { doc }));
  if (!print.ok) throw new Error(print.reason);
  expect(print.html).toContain('style="width:60%;margin:0 auto;table-layout:fixed;overflow-wrap:anywhere"');
  const columnsOnly = await exportLocalPrint(await requestOf(plain.nodes, { doc: plain }));
  if (!columnsOnly.ok) throw new Error(columnsOnly.reason);
  expect(columnsOnly.html).toContain('<table style="table-layout:fixed;overflow-wrap:anywhere"');
  expect(print.html).toContain('<col style="width:20%"><col style="width:80%">');
  expect(print.html).toContain('<tr style="height:24pt">');
  expect(print.html).toContain('style="text-align:right"');
  const tokens = [
    ...Array.from({ length: 4 }, (_, n) => `V5PARAGRAPH${n}END`),
    ...Array.from({ length: 18 }, (_, n) => `V5LIST${Math.floor(n / 9)}LEVEL${n % 9}END`),
    "V5CELLHEADER", "V5COLUMNHEADER", "V5CELLVALUE", "V5COLUMNVALUE",
  ];
  // The documented LaTeX limitation is layout/list depth, not loss of document text.
  const tex = buildTex(doc as unknown as CanonicalDocumentV4, {
    title: "Ogledni rad", citations: texCitationsOf(citationStyleOf(DEFAULT_STYLE_ID)!, doc.sources),
  });
  for (const token of tokens) {
    expect(body).toContain(token);
    expect(print.html).toContain(token);
    expect(tex).toContain(token);
  }
});

describe("soft and non-breaking hyphens", () => {
  it("go to Word as its own elements", async () => {
    const { body: xml } = await docxOf([{ type: "paragraph", id: id(1), children: [text("ras\u00adtava i pdf\u2011a")] }]);
    expect(xml).toContain("<w:softHyphen/>");
    expect(xml).toContain("<w:noBreakHyphen/>");
    expect(xml).not.toMatch(/[\u00ad\u2011]/);
  });
});

it("writes small capitals and letter spacing into Word and the print page (ED-POB-116)", async () => {
  const nodes = [{ type: "paragraph", id: id(1), children: [text("Naslov", ["smallCaps", { twips: -20, type: "letterSpacing" }])] }];
  const { body: xml } = await docxOf(nodes);
  expect(xml).toContain('<w:rPr><w:smallCaps/><w:spacing w:val="-20"/></w:rPr>');
  const print = await exportLocalPrint(await requestOf(nodes));
  if (!print.ok) throw new Error(print.reason);
  expect(print.html).toContain("font-variant:small-caps");
  expect(print.html).toContain("letter-spacing:-1pt");
});

// ED-POB-38: a footnote with formatted text, a link and a citation goes out whole; an old one gives the bytes it gave.
describe("a footnote with formatted content", () => {
  const NOTE = { type: "footnote", text: "Usporedi  i važan dio te opis.", content: [
    text("Usporedi "), { type: "citation", sourceId: SOURCE.id, locator: "4" }, text(" i "), text("važan dio", ["bold"]), text(" te "),
    text("opis", ["italic", { type: "link", href: "https://primjer.invalid/opis" }]), text("."),
  ] };
  const paragraph = (...children: unknown[]) => [{ type: "paragraph", id: id(1), children: [text("Tekst"), ...children] }];

  it("in the .docx, with its link as a relation of the footnotes and its source in the literature", async () => {
    const { files, body } = await docxOf(paragraph(NOTE));
    const notes = files.get("word/footnotes.xml")!;
    expect([...notes.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g)].map((run) => run[1]).join("")).toBe(" Usporedi (Probić, 2020: 4) i važan dio te opis.");
    expect(notes).toContain('<w:rPr><w:b/></w:rPr><w:t xml:space="preserve">važan dio');
    const link = /<w:hyperlink r:id="(rId\d+)"/.exec(notes)![1]!;
    expect(files.get("word/_rels/footnotes.xml.rels")).toContain(`Id="${link}"`);
    expect(files.get("word/_rels/footnotes.xml.rels")).toContain('Target="https://primjer.invalid/opis" TargetMode="External"');
    expect(files.get("word/_rels/document.xml.rels")).not.toContain("primjer.invalid");
    expect(body).toContain("Ogledna knjiga");
  });

  it("says when the citation inside it names no source", async () => {
    const { out, files } = await docxOf(paragraph({ type: "footnote", text: "Vidi", content: [text("Vidi "), { type: "citation", sourceId: id(999) }] }));
    expect(out.notes).toContain("broken-citation");
    expect(files.get("word/footnotes.xml")).toContain("Vidi ");
  });

  it("on the print page and in LaTeX", async () => {
    const input = await requestOf(paragraph(NOTE));
    const print = await exportLocalPrint(input);
    if (!print.ok) throw new Error(print.reason);
    expect(await print.html).toContain('<li>Usporedi (Probić, 2020: 4) i <b>važan dio</b> te <a href="https://primjer.invalid/opis"><i>opis</i></a>.</li>');
    const tex = buildTex(input.doc as unknown as CanonicalDocumentV4, { title: "Ogled", citations: input.citations });
    expect(tex).toMatch(/\\footnote\{Usporedi \\navod\{[^}]+\}\{\(Probić, 2020: 4\)\} i \\textbf\{važan dio\} te \\href\{https:\/\/primjer\.invalid\/opis\}\{\\textit\{opis\}\}\.\}/);
  });

  it("numbers its source at its place in a numeric style, in the text and in the literature", async () => {
    const later = { ...SOURCE, id: id(902), title: "Druga knjiga" };
    const work = { schemaVersion: 4, sources: [later, SOURCE], nodes: paragraph(NOTE, { type: "citation", sourceId: later.id }) } as never;
    const tex = buildTex(work, { title: "Ogled", citations: texCitationsOf(citationStyleOf("ieee")!, [later, SOURCE] as never) } as never);
    expect(tex.indexOf(SOURCE.title)).toBeGreaterThan(0);
    expect(tex.indexOf(SOURCE.title)).toBeLessThan(tex.indexOf("Druga knjiga"));
  });

  it("an old footnote is written as before", async () => {
    const { files } = await docxOf(paragraph({ type: "footnote", text: "Obična bilješka." }));
    expect(files.has("word/_rels/footnotes.xml.rels")).toBe(false);
    expect(files.get("word/footnotes.xml")).toContain('<w:footnoteRef/></w:r><w:r><w:t xml:space="preserve"> Obična bilješka.</w:t></w:r></w:p>');
  });
});

it("prints and writes each axis of a v5 cell alignment, including top over bottom", async () => {
  const node = {
    type: "table", id: id(1), rows: [["Grad", "Udio"], ["Osijek", "12"]], header: true, stripes: false, landscape: false,
    columnAligns: ["left", "right"], verticalAlign: "bottom",
    cellAligns: [{ row: 0, column: 0, horizontal: "center" }, { row: 0, column: 1, horizontal: "center", vertical: "center" },
      { row: 1, column: 1, horizontal: "right", vertical: "top" }],
  };
  expect(validateDocumentV5(docOf([node])).ok).toBe(true);
  const { body } = await docxOf([node]);
  const cells = body.match(/<w:tc>.*?<\/w:tc>/gu)!;
  const print = await exportLocalPrint(await requestOf([node]));
  if (!print.ok) throw new Error(print.reason);
  const axes = [["center", "bottom"], ["center", "center"], ["left", "bottom"], ["right", "top"]];
  axes.forEach(([x, y], i) => {
    expect(cells[i]).toContain(`<w:vAlign w:val="${y}"/>`);
    expect(cells[i]).toContain(`<w:jc w:val="${x}"/>`);
    expect(print.html).toContain(`style="text-align:${x};vertical-align:${y === "center" ? "middle" : y}">${node.rows.flat()[i]}`);
  });
});

it("keeps all v5 list styles, starts and restarts in print and Word", async () => {
  const styles = ["decimalDot", "decimalParen", "lowerLetterParen", "upperLetterDot", "lowerRomanDot", "upperRomanDot",
    "disc", "circle", "square", "dash"];
  const styled = styles.map((listStyle, i) => ({ ...item(i + 1, i < 6 ? "orderedItem" : "bulletItem"), listStyle }));
  const nodes = [...styled, { ...item(11, "orderedItem"), start: 32767 },
    { ...item(12, "orderedItem", 1), start: 4, listStyle: "upperRomanDot" },
    { ...item(13, "orderedItem"), start: 1 }, item(14, "orderedItem")];
  const doc = docOf(nodes);
  expect(validateDocumentV5(doc).ok).toBe(true);
  const places = listPlaces(doc);
  const markers = ["1.", "2)", "c)", "D.", "v.", "VI.", "•", "◦", "▪", "–"];
  expect(places.slice(0, 10).map(p => p?.marker)).toEqual(markers);
  expect(places.slice(10).map(p => p?.number)).toEqual([32767, 4, 1, 2]);
  const print = await exportLocalPrint(await requestOf(nodes));
  if (!print.ok) throw new Error(print.reason);
  for (const mark of [...markers, "IV."]) expect(print.html).toContain(`list-style-type:'${mark} '`);
  expect(print.html).toContain('<li value="32767" style="list-style-type:none"><span style="overflow-wrap:anywhere">32767.</span> stavka 11');
  expect(print.html).toContain('<li value="1">stavka 13');
  expect(print.html).toContain('<li value="2">stavka 14');
  const { files, body } = await docxOf(nodes);
  const xml = files.get("word/numbering.xml")!;
  expect(wellFormed(xml)).toBe(true);
  const definitions = new Map([...xml.matchAll(/<w:num w:numId="(\d+)">(.*?)<\/w:num>/g)].map(([, id, def]) => [id, def!]));
  const applied = [...body.matchAll(/<w:numId w:val="(\d+)"\/>/g)].map(([, n]) => definitions.get(n)!);
  const formats = ["decimal", "decimal", "lowerLetter", "upperLetter", "lowerRoman", "upperRoman", "bullet", "bullet", "bullet", "bullet"];
  formats.forEach((value, i) => {
    expect(applied[i]).toContain(`<w:numFmt w:val="${value}"/>`);
    expect(applied[i]).toContain(`<w:lvlText w:val="${i < 6 ? "%1" + markers[i]!.slice(-1) : markers[i]}"/>`);
  });
  expect(applied[10]).toContain('<w:startOverride w:val="32767"/>');
  expect(applied[11]).toContain('<w:startOverride w:val="4"/>');
  expect(applied[11]).toContain('<w:numFmt w:val="upperRoman"/>');
  expect(applied[12]).toContain('<w:startOverride w:val="1"/>');
  expect(applied[13]).toEqual(applied[12]);
});

it("writes (i) and 1.1 lists in print and Word", async () => {
  const nodes = [
    { ...item(1, "orderedItem"), listStyle: "lowerRomanParens" },
    { ...item(2, "orderedItem"), start: 3, listStyle: "decimalMultilevel" },
    { ...item(3, "orderedItem", 1), listStyle: "decimalMultilevel" },
    { ...item(4, "orderedItem", 1), listStyle: "decimalMultilevel" },
  ];
  expect(validateDocumentV5(docOf(nodes)).ok).toBe(true);
  const markers = ["(i)", "3", "3.1", "3.2"];
  expect(listPlaces(docOf(nodes)).map(p => p?.marker)).toEqual(markers);
  const print = await exportLocalPrint(await requestOf(nodes));
  if (!print.ok) throw new Error(print.reason);
  for (const mark of markers) expect(print.html).toContain(`list-style-type:'${mark} '`);
  const { files } = await docxOf(nodes);
  const xml = files.get("word/numbering.xml")!;
  expect(wellFormed(xml)).toBe(true);
  for (const text of ["(%1)", "3", "3.1", "3.2"]) expect(xml).toContain(`<w:lvlText w:val="${text}"/>`);
});

it("wraps even an unused restart level when the next list starts below the maximum", async () => {
  const { files } = await docxOf([
    { ...item(1, "orderedItem"), start: 32767 },
    { ...item(2, "orderedItem", 1), start: 4 },
    item(3, "orderedItem"),
  ]);
  const xml = files.get("word/numbering.xml")!;
  expect(xml).toContain('<w:startOverride w:val="32767"/>');
  expect(xml).toContain('<w:startOverride w:val="4"/>');
  expect(xml).not.toContain('w:val="32768"');
});

it("keeps long v5 markers inside the printed area at list boundaries", async () => {
  const nodes = [
    { ...item(1, "orderedItem"), start: 780, listStyle: "upperLetterDot" },
    { ...item(2, "orderedItem"), listStyle: "upperLetterDot" },
    { ...item(3, "orderedItem", 1), start: 3999, listStyle: "upperRomanDot" },
    { ...item(4, "orderedItem", 2), start: 32767 },
    item(5, "orderedItem", 2),
    { ...item(6, "orderedItem"), start: 75, listStyle: "upperLetterDot" },
    { ...item(7, "orderedItem"), start: 65, listStyle: "upperLetterDot" },
  ];
  const print = await exportLocalPrint(await requestOf(nodes));
  if (!print.ok) throw new Error(print.reason);
  for (const [i, mark] of [[1, "Z".repeat(30) + "."], [3, "MMMCMXCIX."], [4, "m".repeat(32) + "dcclxvii."], [6, "WWW."], [7, "MMM."]] as const) {
    expect(print.html).toContain(`style="list-style-type:none"><span style="overflow-wrap:anywhere">${mark}</span> stavka ${i}`);
  }
  expect(print.html).toContain("list-style-type:'A. '");
  expect(print.html).toContain('<li value="1">stavka 5');
});

it("prints only real item markers when a v5 list jumps a level", async () => {
  const print = await exportLocalPrint(await requestOf([
    item(1, "orderedItem"), item(2, "orderedItem", 2),
    item(3, "bulletItem"), item(4, "bulletItem", 2),
  ]));
  if (!print.ok) throw new Error(print.reason);
  expect(print.html).toContain('<ol><li style="list-style-type:none"><ol><li value="1">stavka 2');
  expect(print.html).toContain('<ul><li style="list-style-type:none"><ul><li>stavka 4');
});

it("keeps historical level labels separate from explicit Word lettering after z", async () => {
  const nodes = [...Array.from({ length: 28 }, (_, i) => item(i + 1, "orderedItem", 1)),
    { ...item(29, "orderedItem", 1), start: 28, listStyle: "lowerLetterParen" }];
  expect(listPlaces(docOf(nodes)).slice(-3).map(place => place?.marker)).toEqual(["aa)", "ab)", "bb)"]);
  const print = await exportLocalPrint(await requestOf(nodes));
  if (!print.ok) throw new Error(print.reason);
  expect(print.html).toContain("list-style-type:'ab) '");
  expect(print.html).toContain("list-style-type:'bb) '");
  const { files, body } = await docxOf(nodes);
  const xml = files.get("word/numbering.xml")!;
  expect(wellFormed(xml)).toBe(true);
  const defs = new Map([...xml.matchAll(/<w:num w:numId="(\d+)">(.*?)<\/w:num>/g)].map(([, id, def]) => [id, def!]));
  const applied = [...body.matchAll(/<w:numId w:val="(\d+)"\/>/g)].map(([, n]) => defs.get(n)!);
  expect(applied[27]).toContain('<w:lvlText w:val="ab)"/>');
  expect(applied[28]).toContain('<w:lvlText w:val="%2)"/>');
  expect(applied[28]).toContain('<w:numFmt w:val="lowerLetter"/>');
  expect(applied[28]).toContain('<w:startOverride w:val="28"/>');
});

describe("colored text in the local exports", () => {
  const colored = [{ type: "paragraph", id: id(1), children: [text("Plavo", ["strike", { type: "textColor", color: "blue" }])] }];

  it("is written in its exact color to the .docx and to print", async () => {
    expect((await docxOf(colored)).body).toContain('<w:strike/><w:color w:val="1849DC"/>');
    const printed = await exportLocalPrint(await requestOf(colored));
    expect(printed.ok && printed.html).toContain('<span style="color:#1849dc"><s>Plavo</s></span>');
  });
});

describe("captions in an appendix in the local .docx", () => {
  const picture = async (n: number) => ({ type: "image", id: id(n), widthPercent: 50, align: "center", landscape: false, attachmentId: id(500 + n), attachmentSha256: (await sha256Hex(PNG))!, title: `Ogledna slika ${n}` });

  it("carry its letter before the field, restart the count and keep drawing ids apart", async () => {
    const heading = (n: number, appendix?: true) => ({ type: "heading", id: id(n), level: 1, children: [text(`Naslov ${n}`)], ...(appendix && { appendix }) });
    const { body, files } = await docxOf([heading(1), await picture(2), heading(3, true), await picture(4), await picture(5)]);
    expect(body.match(/SEQ Slika \\\* ARABIC (\\r \d+ )?/g)).toEqual(["SEQ Slika \\* ARABIC ", "SEQ Slika \\* ARABIC \\r 1 ", "SEQ Slika \\* ARABIC "]);
    expect([...body.matchAll(/>A<\/w:t><\/w:r><w:fldSimple w:instr=" SEQ Slika/g)]).toHaveLength(2);
    expect([...body.matchAll(/<wp:docPr id="(\d+)"/g)].map((m) => m[1])).toEqual(["1", "2", "3"]);
    expect([...files.keys()].filter((name) => name.startsWith("word/media/"))).toHaveLength(3);
  });

  it("write one numbered caption for a group of pictures and count on after it", async () => {
    const group = { id: id(900), columns: 2 };
    const ref = (n: number, target: number) => ({ type: "paragraph", id: id(n), children: [{ type: "crossReference", targetId: id(target) }] });
    const { body } = await docxOf([{ ...await picture(2), group }, { ...await picture(3), group }, await picture(4), ref(5, 3), ref(6, 4)]);
    expect(body.match(/SEQ Slika/g)).toHaveLength(2);
    expect(body).toContain("Ogledna slika 3");
    expect(body).not.toContain("Slika 3<");
  });
});

describe("a line break inside a paragraph or a heading (ED-POB-101)", () => {
  const broken = [
    { type: "heading", id: id(1), level: 1, children: [text("Prvi"), { type: "hardBreak" }, text("drugi")] },
    { type: "paragraph", id: id(2), children: [text("jedan"), { type: "hardBreak" }, text("dva")] },
  ];

  it("stays a line break in Word, in the print view and in LaTeX", async () => {
    const { body } = await docxOf(broken);
    expect(body.match(/<w:br\/>/g)).toHaveLength(2);
    const printed = await exportLocalPrint(await requestOf(broken));
    if (!printed.ok) throw new Error(printed.reason);
    expect(printed.html).toContain("jedan<br>dva");
    const tex = buildTex(docOf(broken) as unknown as CanonicalDocumentV4, { title: "Probni rad", citations: texCitationsOf(citationStyleOf(DEFAULT_STYLE_ID)!, docOf(broken).sources) });
    expect(tex).toContain("jedan\\newline{}\ndva");
    expect(tex).not.toContain("Prvidrugi");
  });
});

it("writes the student's own list sign, escaped, in print and Word", async () => {
  const nodes = ['"', "<", "✓"].map((marker, i) => ({ ...item(i + 1, "bulletItem"), listStyle: "square", marker }));
  const doc = docOf(nodes);
  expect(validateDocumentV5(doc).ok).toBe(true);
  expect(listPlaces(doc).map((p) => p?.marker)).toEqual(['"', "<", "✓"]);
  const print = await exportLocalPrint(await requestOf(nodes));
  if (!print.ok) throw new Error(print.reason);
  for (const drawn of ["\\&quot;", "&lt;", "✓"]) expect(print.html).toContain(`list-style-type:'${drawn} '`);
  const { files } = await docxOf(nodes);
  const xml = files.get("word/numbering.xml")!;
  expect(wellFormed(xml)).toBe(true);
  for (const drawn of ["&quot;", "&lt;", "✓"]) expect(xml).toContain(`<w:lvlText w:val="${drawn}"/>`);
});
