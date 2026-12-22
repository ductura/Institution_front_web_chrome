import type { Transform } from "@tiptap/pm/transform";
import { describe, expect, it, vi } from "vitest";

import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV1 } from "@/client/replay-record/replay-steps";
import { BLOCK_D, buildRecord, jcsOf, recordSchema, startNode } from "@/client/replay-record/replay-record.fixture";

import { blockStep, newParagraphReader } from "./new-paragraph";
import { changeTexts, groupChanges } from "./panel-model";
import { historiesOf } from "./video";

const paragraph = recordSchema.nodes.paragraph!;
const END_OF_A = 1 + startNode.firstChild!.content.size;
/** Enter, as the editor records it: the split, then the identifier of the new paragraph. */
const enter = (tr: Transform, at: number) => { tr.split(at, 1, [{ type: paragraph, attrs: { nodeId: null } }]).setNodeAttribute(at + 1, "nodeId", BLOCK_D); };

async function read(edit: (tr: Transform) => void) {
  const record = buildRecord(startNode, [{ at: "10:00", events: [{ edit }] }]);
  const player = await buildReplayPlayer({ startDocument: jcsOf(startNode), segments: record.segments, head: record.head, resumeDocuments: {} }, createBrowserReplayStepsV1());
  if (!player.ok) throw new Error(player.reason);
  const changes = player.entries.flatMap((e) => (e.entry === "change" ? [e.change] : []));
  const texts = changeTexts(historiesOf(changes, player.paragraphHistory));
  const groups = groupChanges(changes, texts, []);
  const isNew = newParagraphReader(changes, player);
  return { player, changes, texts, groups, names: groups.map((g) => [g.kind, isNew(g)]) };
}

describe("a new empty paragraph in a real record", () => {
  it("is Enter at the end of a paragraph, and its identifier is not one more", async () => {
    const { names, changes, player } = await read((tr) => enter(tr, END_OF_A));
    expect(changes.map((c) => c.kind)).toEqual(["structure", "structure"]);
    expect(changes.map((c) => blockStep(player.documentBefore(c.index), player.documentAt(c.index)))).toEqual(["paragraph", "identifier"]);
    expect(names.filter(([, isNew]) => isNew)).toHaveLength(1);
    expect(names.every(([kind]) => kind === "format")).toBe(true);
  });

  // The text goes out of one paragraph with the split and into the other with its identifier.
  it("is not Enter in the middle or at the start of a text, which the record reads as text moved", async () => {
    expect((await read((tr) => enter(tr, 4))).names).toEqual([["delete", false], ["type", false]]);
    expect((await read((tr) => enter(tr, 1))).names).toEqual([["delete", false], ["type", false]]);
  });

  it("is not real formatting", async () => {
    const { names, changes } = await read((tr) => { tr.addMark(1, 5, recordSchema.marks.bold!.create()); });
    expect(changes[0]!.kind).toBe("format");
    expect(names).toEqual([["format", false]]);
  });

  it("is not an empty paragraph taken out, nor a heading made of a paragraph", async () => {
    const out = await read((tr) => { enter(tr, END_OF_A); tr.delete(END_OF_A + 1, END_OF_A + 3); });
    expect(blockStep(out.player.documentBefore(3), out.player.documentAt(3))).toBe("other");
    const heading = await read((tr) => { tr.setBlockType(1, 2, recordSchema.nodes.heading!, { nodeId: startNode.firstChild!.attrs.nodeId as string, level: 2 }); });
    expect(heading.names.some(([, isNew]) => isNew)).toBe(false);
  });
});

describe("blockStep", () => {
  const p = (nodeId: string | null, text?: string) => ({ type: "paragraph", attrs: { nodeId }, ...(text === undefined ? {} : { content: [{ type: "text", text }] }) });
  const doc = (...content: object[]) => ({ type: "doc", content });

  it("reads one more block, and only an empty paragraph", () => {
    expect(blockStep(doc(p("a", "x"), p("b", "y")), doc(p("a", "x"), p(null), p("b", "y")))).toBe("paragraph");
    expect(blockStep(doc(p("a"), p("b")), doc(p("a"), p("b"), p(null)))).toBe("paragraph");
    expect(blockStep(doc(p("a", "x")), doc(p("a", "x"), p(null, "y")))).toBe("other");
    expect(blockStep(doc(p("a", "x")), doc(p("a", "x"), { type: "heading", attrs: { nodeId: null, level: 2 } }))).toBe("other");
    expect(blockStep(doc(p("a", "x")), doc(p("a", "x"), p(null), p(null)))).toBe("other");
  });

  it("reads a paragraph added and another one changed as anything else", () => {
    expect(blockStep(doc(p("a", "x"), p("b", "y")), doc(p("a", "x"), p(null), p("b", "z")))).toBe("other");
  });

  it("reads a change of identifiers alone", () => {
    expect(blockStep(doc(p("a"), p(null)), doc(p("a"), p("b")))).toBe("identifier");
    expect(blockStep(doc(p("a", "x")), doc(p("a", "y")))).toBe("other");
  });

  it("is not certain without two documents", () => {
    expect(blockStep(null, doc(p("a")))).toBe("other");
    expect(blockStep(doc(p("a")), { type: "doc" })).toBe("other");
  });
});

it("compares documents only for the group asked for, and once", () => {
  const empty = { type: "doc", content: [] };
  const documentAt = vi.fn(() => ({ type: "doc", content: [{ type: "paragraph" }] }));
  const documentBefore = vi.fn(() => empty);
  const changes = Array.from({ length: 5000 }, (_, i) => ({ index: i + 1, kind: "structure" }));
  const isNew = newParagraphReader(changes, { documentAt, documentBefore });
  expect(documentAt).not.toHaveBeenCalled();
  for (let i = 0; i < 3; i++) expect(isNew({ first: 40, last: 40, kind: "format" })).toBe(true);
  expect(documentAt).toHaveBeenCalledTimes(1);
  expect(isNew({ first: 41, last: 41, kind: "type" })).toBe(false);
  expect(isNew({ first: 42, last: 42, kind: "format", annotation: "Vraćena verzija" })).toBe(false);
  expect(documentAt).toHaveBeenCalledTimes(1);
});