// @vitest-environment jsdom
// WEB-V21-STEM-LATEX-IZVOZ: the Izvezi item builds rad.tex in the browser from the editor's v4 work. Only invented text.
import { Editor, type JSONContent } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { citationStyleOf } from "../citation-styles/catalog";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV3, createEditorExtensionsV4, NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/schema";
import {
  assignmentIdFromPath, buildLatexOf, buildLatexPackage, readWorkPage, readWorkTimes, downloadLatex, downloadLatexPackage, latexMenuItem, latexStyleOf, texCitationsOf, type LatexStyle,
} from "./latex-export-menu";
import { stemHr } from "./messages.hr";
import { readFormatRules } from "../format-check/format-rules-port";
import { facultyPageFormat } from "../page-format/page-format-of";
import { tiptapToCanonicalV4 } from "../../../../../editor-core/src/editor/interop-v4";
import type { CanonicalDocumentV4 } from "../../../../../editor-core/src/document/document/index";

const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
Range.prototype.getClientRects = rects as never;
Range.prototype.getBoundingClientRect = (() => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })) as never;
Element.prototype.getClientRects = rects as never;

const made: Editor[] = [];
afterEach(() => { while (made.length) made.pop()!.destroy(); vi.restoreAllMocks(); });

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const content: JSONContent = {
  type: "doc",
  content: [
    { type: "heading", attrs: { [NODE_ID_ATTRIBUTE]: ID(1), level: 1 }, content: [{ type: "text", text: "Uvod" }] },
    { type: "paragraph", attrs: { [NODE_ID_ATTRIBUTE]: ID(2) }, content: [{ type: "text", text: "Ogledna tvrdnja " }, { type: "inlineFormula", attrs: { tex: "x^2" } }] },
    { type: "formula", attrs: { [NODE_ID_ATTRIBUTE]: ID(3), tex: "\\frac{a}{b}" } },
  ],
};

function v4(json: JSONContent = content): Editor {
  const element = document.createElement("div");
  document.body.append(element);
  const e = new Editor({ element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(), content: json });
  made.push(e);
  return e;
}
function v3(): Editor {
  const element = document.createElement("div");
  document.body.append(element);
  const e = new Editor({ element, extensions: createEditorExtensionsV3(), content: { type: "doc", content: [{ type: "paragraph", attrs: { [NODE_ID_ATTRIBUTE]: ID(2) }, content: [{ type: "text", text: "Ogledni odlomak." }] }] } });
  made.push(e);
  return e;
}
const READY: LatexStyle = { kind: "ready", style: citationStyleOf("apa")! };

describe("latexMenuItem", () => {
  it("is on for a v4 work with the style ready", () => {
    expect(latexMenuItem(v4(), 4, READY)).toEqual({ id: "latex", label: "LaTeX (.tex)", disabled: false, hint: "za odsjeke koji ga traže" });
  });
  it("is off with a reason when the work is not in v4 (also when the version lies about a v3 schema)", () => {
    expect(latexMenuItem(v3(), 3, READY)).toMatchObject({ disabled: true, hint: stemHr.latex.menuNeedsV4 });
    expect(latexMenuItem(v3(), 4, READY)).toMatchObject({ disabled: true, hint: stemHr.latex.menuNeedsV4 });
    expect(latexMenuItem(v4(), undefined, READY)).toMatchObject({ disabled: true, hint: stemHr.latex.menuNeedsV4 });
  });
  it("is off with its own reason while the style loads or when it cannot be read, and without an editor", () => {
    expect(latexMenuItem(v4(), 4, { kind: "loading" })).toMatchObject({ disabled: true, hint: stemHr.latex.menuStyleLoading });
    expect(latexMenuItem(v4(), 4, { kind: "failed" })).toMatchObject({ disabled: true, hint: stemHr.latex.menuStyleFailed });
    expect(latexMenuItem(null, 4, READY).disabled).toBe(true);
    const gone = v4(); gone.destroy();
    expect(latexMenuItem(gone, 4, READY).disabled).toBe(true);
  });
});

describe("buildLatexOf", () => {
  it("gives the same text for the same work, with the formula as $…$ and the equation for the block", () => {
    const a = buildLatexOf(v4(), 4, READY, "Ogledni rad");
    const b = buildLatexOf(v4(), 4, READY, "Ogledni rad");
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(a.tex).toBe(b.tex);
    expect(a.tex).toContain("$x^2$");
    expect(a.tex).toContain("\\begin{equation}");
    expect(a.tex).toContain("\\frac{a}{b}");
    expect(a.tex).toContain("\\section{Uvod}");
  });
  it("changes with the work (a test that fails without the export reading the editor)", () => {
    const first = buildLatexOf(v4(), 4, READY);
    const edited = v4({ type: "doc", content: [{ type: "paragraph", attrs: { [NODE_ID_ATTRIBUTE]: ID(2) }, content: [{ type: "text", text: "Sasvim drugi tekst." }] }] });
    const second = buildLatexOf(edited, 4, READY);
    expect(first.ok && second.ok && first.tex !== second.tex).toBe(true);
    expect(second.ok && second.tex).toContain("Sasvim drugi tekst.");
  });
  it("refuses a v3 work and an unready style instead of building something else", () => {
    expect(buildLatexOf(v3(), 3, READY)).toEqual({ ok: false, reason: stemHr.latex.menuNeedsV4 });
    expect(buildLatexOf(v4(), 4, { kind: "loading" })).toEqual({ ok: false, reason: stemHr.latex.menuStyleLoading });
  });
});

describe("downloadLatex", () => {
  it("starts a download named rad.tex for a v4 work and none otherwise", () => {
    const names: string[] = [];
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:x");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function click(this: HTMLAnchorElement) { names.push(this.download); });
    expect(downloadLatex(v4(), 4, READY)).toBe(true);
    expect(names).toEqual(["rad.tex"]);
    expect(downloadLatex(v3(), 3, READY)).toBe(false);
    expect(names).toEqual(["rad.tex"]);
  });
  it("reports a refusing browser as false", () => {
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => { throw new Error("no"); });
    expect(downloadLatex(v4(), 4, READY)).toBe(false);
  });
});

describe("downloadLatexPackage", () => {
  const read = async () => ({ kind: "unavailable" as const });
  it("uses the work's language and makes no file when it cannot be read", async () => {
    const blobs: Blob[] = [];
    vi.spyOn(URL, "createObjectURL").mockImplementation((b) => { blobs.push(b as Blob); return "blob:x"; });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    expect(await downloadLatexPackage(v4(), 4, READY, read, "", async () => null)).toEqual({ ok: false, reason: stemHr.latex.languageUnavailable });
    expect(blobs).toHaveLength(0);
    expect(await downloadLatexPackage(v4(), 4, READY, read, "", async () => "en")).toEqual({ ok: true, fileName: "rad.tex", images: 0 });
    const tex = await new Promise<string>((done) => { const r = new FileReader(); r.onload = () => done(String(r.result)); r.readAsText(blobs[0]!); });
    expect(tex).toContain("\\usepackage[english]{babel}");
  });
});

describe("Times New Roman from the faculty rules", () => {
  const rules = (font: string | null) => async () => ({ ok: true as const, body: {
    wordMin: null, wordMax: null, minSources: 0, requiredSections: [], citationStyle: "fpzg", font, size: 12, spacing: 1.5,
  } });

  it("is asked for only where the rules allow it", async () => {
    expect(await readWorkTimes("a", rules("Times New Roman"))).toBe(true);
    expect(await readWorkTimes("a", rules("Arial ili Times New Roman"))).toBe(true);
    expect(await readWorkTimes("a", rules("Arial"))).toBe(false);
    expect(await readWorkTimes("a", rules(null))).toBe(false);
    expect(await readWorkTimes("a", async () => ({ ok: false as const, status: 503 }))).toBe(false);
  });

  it("sets the text in Times only then", async () => {
    const built = buildLatexOf(v4(), 4, READY);
    expect(built.ok && built.tex).not.toContain("{ptm}");
    const tex = async (times: boolean) => {
      const out = await buildLatexPackage((tiptapToCanonicalV4(content) as { doc: CanonicalDocumentV4 }).doc, "", texCitationsOf(citationStyleOf("apa")!), async () => ({ kind: "unavailable" }), "hr", times);
      return out.ok ? out.blob.text() : "";
    };
    expect(await tex(true)).toContain("\\renewcommand{\\rmdefault}{ptm}");
    expect(await tex(false)).not.toContain("{ptm}");
  });
});

describe("the page from the faculty rules (ED-POB-52)", () => {
  // The same verified margins rule the server's Word and PDF read (faculty-page.ts).
  const answer = (status: "verified" | "unverified", value: unknown) => async () => ({ ok: true as const, body: {
    wordMin: null, wordMax: null, minSources: 0, requiredSections: [], citationStyle: "fpzg", font: null, size: 11, spacing: 2,
    facultyRules: { profileId: "primjer", packageVersion: "1.0.0", citationStyle: null,
      rules: [{ ruleId: "primjer--margins", label: "Margine", category: "page", value, status }] },
  } });
  const sides = { top: 2, right: 2.5, bottom: 3, left: 3.5 };
  const texOf = async (page: Awaited<ReturnType<typeof readWorkPage>>) => {
    const out = await buildLatexPackage((tiptapToCanonicalV4(content) as { doc: CanonicalDocumentV4 }).doc, "", texCitationsOf(citationStyleOf("apa")!), async () => ({ kind: "unavailable" }), "hr", false, page);
    return out.ok ? out.blob.text() : "";
  };

  // MARGINE: one source. The server's Word and PDF read the same rule, in the server repository.
  it("gives the editor's sheet and the LaTeX export the same margins", async () => {
    const read = answer("verified", sides);
    const sheet = facultyPageFormat(await readFormatRules("a", read))!;
    expect(sheet.margins).toEqual(sides);
    expect((await readWorkPage("a", read))!.margins).toEqual(sheet.margins);
  });

  it("writes the rule's margins, size and spacing", async () => {
    const tex = await texOf(await readWorkPage("a", answer("verified", sides)));
    expect(tex).toContain("\\usepackage[top=2cm,right=2.5cm,bottom=3cm,left=3.5cm]{geometry}");
    expect(tex).toContain("\\documentclass[11pt,a4paper]{article}");
    expect(tex).toContain("\\doublespacing");
  });

  it("keeps 2.5 cm when the margins rule is not verified or out of range", async () => {
    for (const read of [answer("unverified", sides), answer("verified", { ...sides, left: 9 })]) {
      expect(await texOf(await readWorkPage("a", read))).toContain("\\usepackage[margin=2.5cm]{geometry}");
    }
  });

  it("is the default page when the rules cannot be read", async () => {
    const page = await readWorkPage("a", async () => ({ ok: false as const, status: 503 }));
    expect(page).toBeUndefined();
    const tex = await texOf(page);
    expect(tex).toContain("\\documentclass[12pt,a4paper]{article}");
    expect(tex).toContain("\\usepackage[margin=2.5cm]{geometry}");
    expect(tex).toContain("\\onehalfspacing");
  });
});

describe("style and address", () => {
  it("reads the assignment from the work address only", () => {
    expect(assignmentIdFromPath("/student/radni-prostor/abc")).toBe("abc");
    expect(assignmentIdFromPath("/aplikacija/student/radni-prostor/abc/")).toBe("abc");
    expect(assignmentIdFromPath("/student/radni-prostor/abc/predaja")).toBeNull();
    expect(assignmentIdFromPath("/nastavnik/rad/abc")).toBeNull();
  });
  it("keeps loading, error and a style apart, and the default style when there is no assignment", () => {
    expect(latexStyleOf({ kind: "loading" })).toEqual({ kind: "loading" });
    expect(latexStyleOf({ kind: "error" })).toEqual({ kind: "failed" });
    expect(latexStyleOf(null).kind).toBe("ready");
    expect(latexStyleOf({ kind: "fallback", id: "fpzg", style: citationStyleOf("fpzg")! })).toEqual({ kind: "failed" });
    expect(latexStyleOf({ kind: "footnote", style: citationStyleOf("fpzg")! }).kind).toBe("ready");
    const style = citationStyleOf("ieee")!;
    expect(latexStyleOf({ kind: "style", id: "ieee", style })).toEqual({ kind: "ready", style });
  });
  it("cites through the institution's style", () => {
    const source = { id: ID(9), authors: [{ kind: "person", family: "Primjer", given: "Ana" }], title: "Ogledni naslov", year: 2020, type: "book", place: "Zagreb", publisher: "Ogledna naklada" } as never;
    const apa = texCitationsOf(citationStyleOf("apa")!);
    expect(apa.inText(source)).toContain("Primjer");
    expect(apa.entry(source)).toContain("Ogledni naslov");
    expect(apa.order([source])).toHaveLength(1);
  });
  const src = (n: number, family: string, title: string) => ({ id: ID(n), authors: [{ kind: "person", family, given: "Ana" }], title, year: 2020, type: "book", place: "Zagreb", publisher: "Ogledna naklada" }) as never;
  it("gives same-author same-year sources the same suffix in the text and in the list", () => {
    const [a, b] = [src(9, "Primjer", "Alfa"), src(10, "Primjer", "Beta")];
    const apa = texCitationsOf(citationStyleOf("apa")!, [a, b]);
    expect(apa.inText(a)).toContain("2020a");
    expect(apa.inText(b)).toContain("2020b");
    const entries = apa.order([b, a]).map(apa.entry);
    expect(entries[0]).toContain("2020a");
    expect(entries[1]).toContain("2020b");
  });
  it("numbers a numeric style by first citation and lists the entries in that order", () => {
    const [a, b] = [src(9, "Primjer", "Alfa"), src(10, "Zorić", "Beta")];
    const ieee = texCitationsOf(citationStyleOf("ieee")!, [a, b]);
    expect(ieee.inText(b)).toBe("[1]");
    expect(ieee.inText(a)).toBe("[2]");
    expect(ieee.inText(b)).toBe("[1]");
    const entries = ieee.order([a, b]).map(ieee.entry);
    expect(entries[0]).toMatch(/^\[1\]/);
    expect(entries[0]).toContain("Beta");
    expect(entries[1]).toMatch(/^\[2\]/);
  });
  it("lists IEEE sources in the IEEE form and Vancouver in the shared form", () => {
    const a = src(9, "Primjer", "Alfa");
    const ieee = texCitationsOf(citationStyleOf("ieee")!, [a]);
    ieee.inText(a);
    expect(ieee.entry(a)).toMatch(/^\[1\] [A-ZČĆŽŠĐ]\. Primjer, Alfa\./);
    expect(ieee.entry(a)).not.toContain("(2");
    const vancouver = texCitationsOf(citationStyleOf("vancouver")!, [a]);
    vancouver.inText(a);
    expect(vancouver.entry(a)).toMatch(/^1\. Primjer, \w+ \(\d{4}\) Alfa/);
  });
});
