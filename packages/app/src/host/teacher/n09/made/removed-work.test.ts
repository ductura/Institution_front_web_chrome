import { describe, expect, it, onTestFinished, vi } from "vitest";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { buildRecordV4, typeAtV4, V4_START_JCS, type V4Edit } from "@/client/replay-record/replay-record-v4.fixture";
import { createBrowserReplayStepsV4 } from "@/client/replay-record/replay-steps";
import { removedAcrossWork } from "./removed-work";

const a = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const b = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const text = "Ogledni odlomak.";
const append = (nodeId: string): V4Edit => s => s.tr.insert(s.doc.content.size,
  s.schema.nodes.paragraph!.create({ nodeId }, s.schema.text(text, [s.schema.marks.bold!.create()])));
const drop: V4Edit = s => s.tr.delete(s.doc.firstChild!.nodeSize, s.doc.content.size);

async function replay(...plans: V4Edit[][]) {
  const { segments, head } = await buildRecordV4(plans, {
    writing: plans.map((_, i) => ({ at: new Date(Date.UTC(2026, 8, 1 + i)).toISOString(), sessionId: "ogledna-" + i })),
  });
  const result = await buildReplayPlayer({ startDocument: V4_START_JCS, segments, head, resumeDocuments: {} }, createBrowserReplayStepsV4());
  if (!result.ok) throw new Error(result.reason);
  return result;
}
const target = (player: Awaited<ReturnType<typeof replay>>) =>
  ({ player, role: "student", editable: true, submitted: false }) as const;

describe("R-12 and R-107: verified removals across the work", () => {
  it("uses original segment and step coordinates and selects only one of two equal paragraphs", async () => {
    const player = await replay([typeAtV4(1, "Prvi."), append(a), append(b)], [drop], [append(a), drop]);
    const { rows, complete, select } = removedAcrossWork(player);
    expect(complete).toBe(true);
    expect(rows).toEqual([
      { index: 6, segment: 1, id: a, text },
      { index: 6, segment: 1, id: b, text },
      { index: 9, segment: 2, id: a, text },
    ]);
    const result = select(rows[1]!, target(player));
    expect(result).toMatchObject({ source: rows[1], paragraph: {
      id: b, type: "paragraph", children: [{ type: "text", text, marks: ["bold"] }],
    } });
    expect(Object.keys(result!).sort()).toEqual(["paragraph", "source"]);
    expect(select({ ...rows[1]! }, target(player))).toBeNull();
    expect(select(rows[1]!, target({ ...player }))).toBeNull();
    for (const change of [{ role: "teacher" as const }, { editable: false }, { submitted: true }])
      expect(select(rows[1]!, { ...target(player), ...change })).toBeNull();
  });

  it("distinguishes moves, renames, text changes and reappearance from a transferable removal", async () => {
    const renamed = await replay([append(a)], [s => s.tr.replaceWith(s.doc.firstChild!.nodeSize, s.doc.content.size,
      s.schema.nodes.paragraph!.create({ nodeId: b }, s.doc.lastChild!.content))]);
    expect(removedAcrossWork(renamed).rows).toEqual([]);
    const moved = await replay([append(a)], [s => s.tr.replaceWith(0, s.doc.content.size, [s.doc.lastChild!, s.doc.firstChild!])]);
    expect(removedAcrossWork(moved).rows).toEqual([]);
    const edited = await replay([append(a)], [typeAtV4(3, "X")]);
    expect(removedAcrossWork(edited).rows).toEqual([]);
    const again = await replay([append(a), drop], [append(a)]);
    const model = removedAcrossWork(again);
    expect(model.rows).toHaveLength(1);
    expect(model.select(model.rows[0]!, target(again))).toBeNull();
  });

  it("does not select a paragraph that has reappeared inside a box", async () => {
    const nested: V4Edit = s => s.tr.insert(s.doc.content.size, s.schema.nodes.box!.create(
      { nodeId: b, kind: "theorem" }, s.schema.nodes.paragraph!.create({ nodeId: a }, s.schema.text(text))));
    const player = await replay([append(a)], [drop], [nested]);
    const model = removedAcrossWork(player);
    expect(model.complete).toBe(true);
    expect(model.rows[0]!.id).toBe(a);
    expect(player.documentAt(player.total)).toMatchObject({
      content: [expect.anything(), { type: "box", content: [{ attrs: { nodeId: a } }] }],
    });
    expect(model.select(model.rows[0]!, target(player))).toBeNull();
  });

  it("does not flatten the deleted paragraph to text when it contains a note", async () => {
    // Keep cloned JSON in the vitest VM. The native Node clone produces
    // foreign prototypes which the editor intentionally rejects.
    vi.stubGlobal("structuredClone", (value: unknown) =>
      value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
    onTestFinished(() => { vi.unstubAllGlobals(); });
    const player = await replay([append(a), s => s.tr.insert(s.doc.content.size - 1,
      s.schema.nodes.footnote!.create({ text: "Ogledna bilješka" })), drop]);
    const model = removedAcrossWork(player);
    expect(model.rows).toHaveLength(1);
    expect(model.select(model.rows[0]!, target(player))).toBeNull();
  });

  it("shows a verified step but does not transfer across a break, a device warning or a stopped record", async () => {
    const player = await replay([append(a), drop]);
    const gap = { entry: "gap", beforeIndex: 1, gap: "starts_later" } as const;
    for (const partial of [
      { ...player, end: "stopped" as const },
      { ...player, entries: [gap, ...player.entries] },
      { ...player, entries: player.entries.map(e => e.entry === "gap" ? e :
        { ...e, change: { ...e.change, stepsNotReceived: true as const } }) },
    ]) {
      const model = removedAcrossWork(partial);
      expect(model.complete).toBe(false);
      expect(model.rows).toHaveLength(1);
      expect(model.select(model.rows[0]!, target(partial))).toBeNull();
    }
    const invalid = removedAcrossWork({ ...player, documentBefore: () => null });
    expect(invalid.complete).toBe(false);
    expect(invalid.rows).toEqual([]);
  });
});
