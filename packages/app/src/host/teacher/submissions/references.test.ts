// ED-PREDAJE-PRIKAZ: the teacher's read shows citations, footnotes and the list of literature as they are, never the
// placeholders "[navod]" and "[bilješka]". Invented data only.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { FIXTURE_V4 } from "../../../../../editor-core/src/document/document/fixture-v4.ts";
import { citationStyleOf } from "../../editor/citation-styles/catalog";
import { documentBlocks } from "./model";
import V4Blocks from "./v4-view/V4Blocks";
import { DEFAULT_REFERENCE_STYLE, type ReferenceStyle } from "./work-style";

const SOURCE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const book = {
  id: SOURCE, type: "book", authors: [{ kind: "person", family: "Oglednić", given: "Ivo" }],
  year: 2019, title: "Ogledna knjiga o kompostu", place: "Zagreb", publisher: "Ogledna naklada",
};
const para = (n: number, children: unknown[]) => ({ type: "paragraph", id: `bbbbbbbb-bbbb-4bbb-8bbb-00000000000${n}`, children });
const t = (text: string) => ({ type: "text", text, marks: [] });

const v4 = (nodes: unknown[], sources: unknown[] = [book]) =>
  JSON.stringify({ ...FIXTURE_V4, sources, nodes });
const html = (document: string, style?: ReferenceStyle) => {
  const view = documentBlocks(document);
  if (view.kind !== "v4") throw new Error(`not v4: ${view.kind}`);
  return renderToStaticMarkup(createElement(V4Blocks, { document: view.document, style }));
};

describe("citations, footnotes and literature of a submitted v4 document", () => {
  const out = html(v4([
    para(1, [t("Kompost je koristan"), { type: "citation", sourceId: SOURCE, locator: "12" }, t(" i jednostavan."), { type: "footnote", text: "Ogledna bilješka o kompostu." }]),
    para(2, [{ type: "citation", sourceId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" }]),
  ]));

  it("shows the in-text citation and the literature entry, not the placeholder", () => {
    expect(out).not.toContain("[navod]");
    expect(out).toContain("Oglednić");
    expect(out).toContain("Ogledna knjiga o kompostu");
    expect(out).toContain('data-notes="literature"');
  });

  it("numbers the footnote in the text and lists its text under the notes", () => {
    expect(out).not.toContain("[bilješka]");
    expect(out).toContain('<sup data-atom="footnote" aria-label="Bilješka 1">1</sup>');
    expect(out).toMatch(/data-notes="footnotes".*<li>Ogledna bilješka o kompostu\.<\/li>/s);
  });

  it("says a citation of a source the document does not list is missing, instead of dropping it", () => {
    expect(out).toContain("(izvor nije u popisu)");
  });

  it("shows no notes section for a document without citations or footnotes", () => {
    const plain = html(v4([para(1, [t("Samo tekst.")])], []));
    expect(plain).not.toContain("data-notes");
  });
});

describe("citations of a submitted v2 document", () => {
  const doc = (children: unknown[], sources: unknown[]) => JSON.stringify({
    schemaVersion: 2, sources, nodes: [{ type: "paragraph", id: "bbbbbbbb-bbbb-4bbb-8bbb-000000000001", children }],
  });

  it("is shown with the citation as text and the literature under it", () => {
    const view = documentBlocks(doc([t("Tekst "), { type: "citation", sourceId: SOURCE }], [book]));
    if (view.kind !== "ready") throw new Error(view.kind);
    expect(view.blocks[0]?.text).toContain("Oglednić");
    expect(view.blocks[0]?.text).not.toContain("[navod]");
    expect(view.literature?.[0]).toContain("Ogledna knjiga o kompostu");
  });

  it("marks a citation of a source that is not listed", () => {
    const view = documentBlocks(doc([{ type: "citation", sourceId: SOURCE }], []));
    if (view.kind !== "ready") throw new Error(view.kind);
    expect(view.blocks[0]?.text).toBe("(izvor nije u popisu)");
  });

  it("reads citations that touch as one bracket, as on the student's sheet", () => {
    const cite = (locator: string) => ({ type: "citation", sourceId: SOURCE, locator });
    const view = documentBlocks(doc([cite("3"), cite("5"), t(" i "), cite("7")], [book]));
    if (view.kind !== "ready") throw new Error(view.kind);
    expect(view.blocks[0]?.text).toBe("(Oglednić, 2019: 3; Oglednić, 2019: 5) i (Oglednić, 2019: 7)");
  });

  it("keeps an invalid document with a citation unreadable, never half shown", () => {
    expect(documentBlocks(doc([{ type: "citation", sourceId: 5 }], [book]))).toEqual({ kind: "unreadable" });
  });
});

describe("submitted version formatting", () => {
  it("reads a canonical v3 document in its own schema with footnotes, chapters and references", () => {
    const id = "77777777-7777-4777-8777-777777777777";
    const nodes = [
      { type: "heading", id, level: 1, children: [t("Uvod")] },
      para(1, [
        { ...t("Primjer"), marks: ["bold"] }, { type: "citation", sourceId: SOURCE },
        { type: "footnote", text: "Primjer bilješke" }, { type: "crossReference", targetId: id },
      ]),
    ];
    const view = documentBlocks(JSON.stringify({ schemaVersion: 3, nodes, sources: [book] }));
    if (view.kind !== "v3") throw new Error(view.kind);
    expect(view.document.schemaVersion).toBe(3);
    const out = renderToStaticMarkup(createElement(V4Blocks, { document: view.document }));
    expect(out).toContain("<strong>Primjer</strong>");
    expect(out).toContain("Ogledna knjiga o kompostu");
    expect(out).toContain("Primjer bilješke");
    expect(out).toContain("poglavlje 1");
    const wrong = para(2, [{ ...t("Primjer"), marks: ["underline"] }]);
    expect(documentBlocks(JSON.stringify({ schemaVersion: 3, nodes: [wrong], sources: [] })).kind).toBe("unreadable");
  });

  it("preserves v4 underline and language without making marked text executable", () => {
    const out = html(v4([para(1, [{ ...t("<a>"), marks: [
      "bold", "italic", "underline", { type: "highlight", color: "#ffff00" }, { type: "lang", lang: "hr" },
    ] }])], []));
    expect(out).toContain("<u>&lt;a&gt;</u>");
    expect(out).toContain('lang="hr"');
    expect(out).toContain('background-color:#ffff00');
    expect(out).not.toContain("<a>");
  });
});

describe("citations in the style kept at the submission (D-332)", () => {
  const IEEE: ReferenceStyle = { style: citationStyleOf("ieee")!, footnotes: false };
  const NOTES: ReferenceStyle = { ...DEFAULT_REFERENCE_STYLE, footnotes: true };
  const nodes = [para(1, [
    t("Prva"), { type: "footnote", text: "Ogledna bilješka." }, t(" pa druga"), { type: "citation", sourceId: SOURCE, locator: "12" },
  ])];
  const v2 = JSON.stringify({
    schemaVersion: 2, sources: [book],
    nodes: [{ type: "paragraph", id: "bbbbbbbb-bbbb-4bbb-8bbb-000000000001", children: [t("Tekst"), { type: "citation", sourceId: SOURCE }] }],
  });

  it("forms the citation of a v4 document in the given style, not in the default one", () => {
    const out = html(v4(nodes), IEEE);
    expect(out).toContain("[1");
    expect(out).not.toBe(html(v4(nodes)));
    // A numbered entry has its number only; an entry without one keeps the bullet.
    expect(out).toMatch(/data-notes="literature".*<ul role="list" style="list-style:none/s);
    expect(html(v4(nodes))).not.toContain("list-style:none");
  });

  it("numbers citations together with footnotes in the footnote style and lists both notes in order", () => {
    const out = html(v4(nodes), NOTES);
    expect(out).toContain('<sup data-atom="footnote" aria-label="Bilješka 1">1</sup>');
    expect(out).toContain('<sup data-atom="citation" aria-label="Bilješka 2">2</sup>');
    expect(out).toMatch(/data-notes="footnotes".*Ogledna bilješka\..*Ogledna knjiga o kompostu.*data-notes="literature"/s);
  });

  it("forms a v2 document in the given style", () => {
    const view = documentBlocks(v2, IEEE);
    if (view.kind !== "ready") throw new Error(view.kind);
    expect(view.blocks[0]?.text).toContain("[1]");
    expect(view.notes).toBeUndefined();
  });

  it("shows a numbered note for a citation of a v2 document in the footnote style", () => {
    const view = documentBlocks(v2, NOTES);
    if (view.kind !== "ready") throw new Error(view.kind);
    expect(view.blocks[0]?.text).toBe("Tekst [1]");
    expect(view.notes).toHaveLength(1);
    expect(view.notes?.[0]).toContain("Ogledna knjiga o kompostu");
  });
});
