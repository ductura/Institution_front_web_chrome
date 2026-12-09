// ED-PREDAJE-PRIKAZ: the teacher's read shows citations, footnotes and the list of literature as they are, never the
// placeholders "[navod]" and "[bilješka]". Invented data only.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { FIXTURE_V4 } from "../../../../../editor-core/src/document/document/fixture-v4.ts";
import { documentBlocks } from "./model";
import V4Blocks from "./v4-view/V4Blocks";

const SOURCE = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const book = {
  id: SOURCE, type: "book", authors: [{ kind: "person", family: "Izmišljenić", given: "Ivo" }],
  year: 2019, title: "Izmišljena knjiga o kompostu", place: "Zagreb", publisher: "Izmišljena naklada",
};
const para = (n: number, children: unknown[]) => ({ type: "paragraph", id: `bbbbbbbb-bbbb-4bbb-8bbb-00000000000${n}`, children });
const t = (text: string) => ({ type: "text", text, marks: [] });

const v4 = (nodes: unknown[], sources: unknown[] = [book]) =>
  JSON.stringify({ ...FIXTURE_V4, sources, nodes });
const html = (document: string) => {
  const view = documentBlocks(document);
  if (view.kind !== "v4") throw new Error(`not v4: ${view.kind}`);
  return renderToStaticMarkup(createElement(V4Blocks, { document: view.document }));
};

describe("citations, footnotes and literature of a submitted v4 document", () => {
  const out = html(v4([
    para(1, [t("Kompost je koristan"), { type: "citation", sourceId: SOURCE, locator: "12" }, t(" i jednostavan."), { type: "footnote", text: "Izmišljena bilješka o kompostu." }]),
    para(2, [{ type: "citation", sourceId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" }]),
  ]));

  it("shows the in-text citation and the literature entry, not the placeholder", () => {
    expect(out).not.toContain("[navod]");
    expect(out).toContain("Izmišljenić");
    expect(out).toContain("Izmišljena knjiga o kompostu");
    expect(out).toContain('data-notes="literature"');
  });

  it("numbers the footnote in the text and lists its text under the notes", () => {
    expect(out).not.toContain("[bilješka]");
    expect(out).toContain('<sup data-atom="footnote" aria-label="Bilješka 1">1</sup>');
    expect(out).toMatch(/data-notes="footnotes".*<li>Izmišljena bilješka o kompostu\.<\/li>/s);
  });

  it("says a citation of a source the document does not list is missing, instead of dropping it", () => {
    expect(out).toContain("[izvor nedostaje]");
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
    expect(view.blocks[0]?.text).toContain("Izmišljenić");
    expect(view.blocks[0]?.text).not.toContain("[navod]");
    expect(view.literature?.[0]).toContain("Izmišljena knjiga o kompostu");
  });

  it("marks a citation of a source that is not listed", () => {
    const view = documentBlocks(doc([{ type: "citation", sourceId: SOURCE }], []));
    if (view.kind !== "ready") throw new Error(view.kind);
    expect(view.blocks[0]?.text).toBe("[izvor nedostaje]");
  });

  it("keeps an invalid document with a citation unreadable, never half shown", () => {
    expect(documentBlocks(doc([{ type: "citation", sourceId: 5 }], [book]))).toEqual({ kind: "unreadable" });
  });
});
