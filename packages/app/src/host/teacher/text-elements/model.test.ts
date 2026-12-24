import { describe, expect, it } from "vitest";

import { citationStyleOf } from "../../editor/citation-styles/catalog";
import { DEFAULT_REFERENCE_STYLE } from "../submissions/work-style";import { buildElements, citationLabel } from "./model";

const SRC = { id: "11111111-1111-4111-8111-111111111111", type: "book", authors: [{ kind: "person", family: "Autor A", given: "Ana" }], year: 2019, title: "Ogledna knjiga", place: "Grad", publisher: "Nakladnik" } as const;
const doc = (children: unknown[]) => ({ schemaVersion: 3, sources: [SRC], nodes: [{ type: "paragraph", id: "22222222-2222-4222-8222-222222222222", children }] }) as never;

describe("text elements", () => {
  it("shows a citation with its locator", () => {
    expect(citationLabel(SRC as never, "14")).toBe("(Autor A, 2019: 14)");
    const e = buildElements(doc([{ type: "text", text: "Tvrdnja ", marks: [] }, { type: "citation", sourceId: SRC.id, locator: "14" }]));
    expect(e.blocks[0]!.pieces[1]).toEqual({ kind: "cite", label: "(Autor A, 2019: 14)" });
    expect(e.hasElements).toBe(true);
  });
  it("shows a citation without a known source as an open place", () => {
    const e = buildElements(doc([{ type: "citation", sourceId: "33333333-3333-4333-8333-333333333333" }]));
    expect(e.blocks[0]!.pieces[0]).toEqual({ kind: "open" });
  });
  it("numbers footnotes in order of appearance", () => {
    const e = buildElements(doc([{ type: "footnote", text: "Prva." }, { type: "text", text: "x", marks: [] }, { type: "footnote", text: "Druga." }]));
    expect(e.notes).toEqual([{ number: 1, text: "Prva." }, { number: 2, text: "Druga." }]);
  });
  it("plain v1 text has no elements", () => {
    const e = buildElements({ schemaVersion: 1, nodes: [{ type: "paragraph", id: "22222222-2222-4222-8222-222222222222", children: [{ type: "text", text: "a", marks: [] }] }] } as never);
    expect(e.hasElements).toBe(false);
    expect(e.notes).toEqual([]);
  });
});

import { elementsOfLive } from "./model";
describe("elementsOfLive (NAS-R19)", () => {
  it("draws a v3 text with a footnote as elements", () => {
    const e = elementsOfLive(doc([{ type: "footnote", text: "Bilješka." }]));
    expect(e?.notes).toEqual([{ number: 1, text: "Bilješka." }]);
  });
  it("leaves a v3 text without elements, a v1 text and no text to the shared reader", () => {
    expect(elementsOfLive(doc([{ type: "text", text: "a", marks: [] }]))).toBeNull();
    expect(elementsOfLive({ schemaVersion: 1 })).toBeNull();
    expect(elementsOfLive(null)).toBeNull();
  });
});

describe("cross references (NAS-R19)", () => {
  it("keeps the heading a cross reference points to", () => {
    const H = "44444444-4444-4444-8444-444444444444";
    const d = { schemaVersion: 3, sources: [], nodes: [
      { type: "heading", id: H, level: 1, children: [{ type: "text", text: "Uvod", marks: [] }] },
      { type: "paragraph", id: "22222222-2222-4222-8222-222222222222", children: [{ type: "crossReference", targetId: H }] }] } as never;
    expect(elementsOfLive(d)?.blocks[1]!.pieces[0]).toEqual({ kind: "ref", heading: "Uvod" });
  });
});

describe("the citation style of a submission (D-332)", () => {
  const cited = doc([{ type: "text", text: "Tvrdnja ", marks: [] }, { type: "citation", sourceId: SRC.id, locator: "14" }, { type: "footnote", text: "Napomena." }]);
  const labels = (e: ReturnType<typeof buildElements>) => e.blocks.flatMap((b) => ("pieces" in b ? b.pieces : [])).filter((p) => p.kind !== "text");

  it("draws a numeric style with its number and the list the number points to", () => {
    const e = buildElements(cited, { style: citationStyleOf("ieee")!, footnotes: false });
    expect(labels(e)[0]).toMatchObject({ kind: "cite", label: expect.stringMatching(/^\[1/) });
    expect(e.literature).toHaveLength(1);
    expect(e.literature![0]).toContain("Ogledna knjiga");
    expect(e.notes).toEqual([{ number: 1, text: "Napomena." }]);
  });
  it("numbers a citation written as a footnote together with the other footnotes", () => {
    const e = buildElements(cited, { ...DEFAULT_REFERENCE_STYLE, footnotes: true });
    expect(labels(e).map((p) => p.kind === "note" && p.number)).toEqual([1, 2]);
    expect(e.notes.map((n) => n.number)).toEqual([1, 2]);
    expect(e.notes[0]!.text).toContain("Ogledna knjiga");
  });
  it("without a style the text is drawn as before", () => {
    const e = buildElements(cited);
    expect(labels(e)[0]).toEqual({ kind: "cite", label: "(Autor A, 2019: 14)" });
    expect(e).not.toHaveProperty("literature");
  });
});
