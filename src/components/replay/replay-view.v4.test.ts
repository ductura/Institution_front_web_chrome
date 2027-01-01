import { describe, expect, it } from "vitest";
import type { CanonicalDocumentV5 } from "@/domain/document/schema";
import { FIXTURE_V4 } from "@/domain/document/fixture-v4";
import { EVIDENCE_SOURCES_V4 } from "@/domain/forensics/evidence-segment-v2";
import { canonicalToTiptapV4, canonicalToTiptapV5 } from "@/editor";
import { messagesEn } from "@/lib/i18n/messages.en";
import { nodeText, replayBlocks, replayCover, replayRichBlock, sourceLabel } from "./replay-view";

it("keeps all v4 data while paragraph offsets count text only", () => {
  const view = replayBlocks(canonicalToTiptapV4(FIXTURE_V4))!;
  expect(view.map(replayRichBlock)).toEqual(FIXTURE_V4.nodes);
  expect(view.map(node => node.id)).toEqual(FIXTURE_V4.nodes.map(node => node.id));
  expect(replayCover(view)).toEqual(FIXTURE_V4.cover);
  expect(nodeText(view[1]!)).toBe("Prvi drugi x2 compost veza zalijepljeno uvezeno");
  expect(view[1]!.children).toHaveLength(9);
  expect(nodeText(view[4]!)).toBe("Svaki konačan skup je ograničen.");
  expect(nodeText(view[5]!)).toBe("");
});

it("keeps the marks and cover of each step even with identical block ids", () => {
  const id = FIXTURE_V4.nodes[0]!.id;
  const before = replayBlocks(canonicalToTiptapV4({
    schemaVersion: 4, sources: [],
    nodes: [{ id, type: "paragraph", children: [{ type: "text", text: "Čitač", marks: ["underline"] }] }],
  }))!;
  const after = replayBlocks(canonicalToTiptapV4(FIXTURE_V4))!;
  expect(replayRichBlock(before[0]!)).toMatchObject({ id, children: [{ marks: ["underline"] }] });
  expect(replayCover(before)).toBeUndefined();
  expect(replayRichBlock(after[0]!)).toEqual(FIXTURE_V4.nodes[0]);
});

it("keeps what only document v5 has: struck text, levels, alignment, indent and column widths", () => {
  const children = [{ type: "text" as const, text: "Ogledni tekst", marks: ["strike" as const] }];
  const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
  const nodes = [
    { type: "paragraph", id: id(1), children, align: "center", indent: 2 },
    { type: "orderedItem", id: id(2), children, level: 8 },
    { type: "bulletItem", id: id(3), children, level: 3 },
    { type: "table", id: id(4), rows: [["a", "b"], ["c", "d"]], header: false, stripes: false, landscape: false, columnWidths: [60, 140] },
    { type: "heading", id: id(5), level: 1, children: [...children, { type: "field", field: "date" }] },
    { type: "paragraph", id: id(6), children: [{ type: "field", field: "chapter" }, ...children] },
    { type: "music", id: id(7), notation: "abc", source: "X:1\nK:C", caption: "Ljestvica" },
  ] as CanonicalDocumentV5["nodes"];
  const view = replayBlocks(canonicalToTiptapV5({ schemaVersion: 5, nodes, sources: [] }))!;
  expect(view.map(replayRichBlock)).toEqual(nodes);
  expect(view.map(nodeText)).toEqual(["Ogledni tekst", "Ogledni tekst", "Ogledni tekst", "", "Ogledni tekst", "Ogledni tekst", ""]);
});

it("refuses an invalid v4 cover instead of discarding it in a legacy reader", () => {
  const json = canonicalToTiptapV4(FIXTURE_V4);
  expect(replayBlocks({ ...json, content: json.content.slice(0, 1), attrs: { sources: [], cover: 1 } })).toBeNull();
});

it("names every recognised source in Croatian and English", () => {
  for (const source of EVIDENCE_SOURCES_V4) {
    expect(sourceLabel(source)).toMatch(/\S/);
    expect(messagesEn.replay.sources[source]).toMatch(/\S/);
  }
});

describe("a line break in the replayed work (ED-POB-101)", () => {
  it("is a newline of the paragraph's and the heading's text, and no atom", () => {
    const content = [{ type: "text", text: "jedan" }, { type: "hardBreak" }, { type: "text", text: "dva" }];
    const blocks = replayBlocks({ type: "doc", attrs: { cover: null, sources: [] }, content: [
      { type: "heading", attrs: { id: "00000000-0000-4000-8000-000000000001", level: 1 }, content },
      { type: "paragraph", attrs: { id: "00000000-0000-4000-8000-000000000002", align: null, indent: null }, content },
    ] })!;
    expect(blocks.map(nodeText)).toEqual(["jedan\ndva", "jedan\ndva"]);
    expect(blocks.flatMap((b) => b.children).every((child) => child.type === "text")).toBe(true);
  });
});
