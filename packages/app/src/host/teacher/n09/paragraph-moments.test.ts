import { expect, it } from "vitest";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { V3_SOURCE } from "@/client/replay-record/replay-record-v3.fixture";
import { buildRecordV4, v4Schema, v4Start, V4_START_JCS, type V4Edit } from "@/client/replay-record/replay-record-v4.fixture";
import { createBrowserReplayStepsV4 } from "@/client/replay-record/replay-steps";
import { paragraphMoments } from "./paragraph-moments";
import { shownRecord } from "./shown-record";

const id = v4Start.firstChild!.attrs.nodeId;
const cite = (locator: string) => v4Schema.nodes.citation!.create({ sourceId: V3_SOURCE.id, locator });
async function real() {
  const events: V4Edit[] = [
    s => s.tr.setDocAttribute("sources", [V3_SOURCE]),
    s => s.tr.insertText("A", 1),
    s => s.tr.insert(2, cite("7")),
    s => s.tr.insertText("B", 1, 2),
    s => s.tr.replaceWith(2, 3, cite("8")),
    s => s.tr.insertText("C", 1, 2),
    s => s.tr.delete(2, 3),
  ];
  const { segments, head } = await buildRecordV4([events]);
  const player = await buildReplayPlayer({ startDocument: V4_START_JCS, segments, head, resumeDocuments: {} }, createBrowserReplayStepsV4());
  if (!player.ok) throw new Error(player.reason);
  return player;
}

it("separates citation counts and two text revisions on the same recorded step axis", async () => {
  const player = await real();
  const result = paragraphMoments(player, id, "B", 5);
  expect(result).toEqual({ citations: [3, 5, 7], revisions: [4, 6],
    previous: { index: 2, text: "A" }, current: { index: 4, text: "B" }, next: { index: 6, text: "C" } });
  expect(paragraphMoments(player, id, "A", 2)?.previous).toBeNull();
  expect(paragraphMoments(player, id, "C", 7)?.next).toBeNull();
  expect(paragraphMoments(player, "other", "B", 5)).toBeNull();
  expect(paragraphMoments(player, id, "A", 5)).toBeNull();
  expect(paragraphMoments(player, id, "C", 8)).toBeNull();
  expect(paragraphMoments({ ...player, end: "stopped" }, id, "B", 5)).toBeNull();
});

it("does not cross a gap or a report in either direction", async () => {
  const player = await real();
  const entries = [...player.entries];
  entries.splice(3, 0, { entry: "gap", beforeIndex: 4, gap: "resumed" });
  entries.splice(6, 0, { entry: "gap", beforeIndex: 6, gap: "resumed" });
  expect(paragraphMoments({ ...player, entries }, id, "B", 4)).toMatchObject({
    previous: null, next: null, citations: [5], revisions: [],
  });
  const marked = player.entries.map(e => e.entry === "change" && [3, 6].includes(e.change.index) ?
    { ...e, change: { ...e.change, stepsNotReceived: true as const } } : e);
  expect(paragraphMoments({ ...player, entries: marked }, id, "B", 4)).toMatchObject({
    previous: null, next: null, citations: [5], revisions: [],
  });
  expect(paragraphMoments({ ...player, entries: marked }, id, "C", 6)).toBeNull();
});

it("keeps the indicated paragraph apart even when two chapters share their title and text", async () => {
  const blockId = (n: number) => `dddddddd-dddd-4ddd-8ddd-${String(n).padStart(12, "0")}`;
  const block = (n: number, tag: "paragraph" | "heading", text: string): V4Edit => state =>
    state.tr.insert(state.doc.content.size, v4Schema.nodes[tag]!.create({
      nodeId: blockId(n), ...(tag === "heading" && { level: 1 }),
    }, v4Schema.text(text)));
  const at = (state: Parameters<V4Edit>[0], n: number) => {
    let pos: number | null = null;
    state.doc.forEach((node, offset) => { if (node.attrs.nodeId === blockId(n)) pos = offset + 1; });
    if (pos === null) throw new Error("Missing synthetic paragraph");
    return Number(pos);
  };
  const change = (n: number, text: string): V4Edit => s => s.tr.insertText(text, at(s, n), at(s, n) + 1);
  const { segments, head } = await buildRecordV4([[
    s => s.tr.setDocAttribute("sources", [V3_SOURCE]),
    block(1, "heading", "Bilješke"), block(2, "paragraph", "A"),
    block(3, "heading", "Bilješke"), block(4, "paragraph", "A"),
    change(4, "B"), change(2, "B"),
    s => s.tr.insert(at(s, 4) + 1, cite("4")),
    s => s.tr.addMark(at(s, 2), at(s, 2) + 1, v4Schema.marks.underline!.create()),
    change(4, "X"), change(2, "C"),
  ]]);
  const raw = await buildReplayPlayer({ startDocument: V4_START_JCS, segments, head, resumeDocuments: {} }, createBrowserReplayStepsV4());
  if (!raw.ok) throw new Error(raw.reason);
  const { player } = shownRecord(raw, []);
  const changes = player.entries.flatMap(e => e.entry === "change" ? [e.change] : []);
  const atB = player.paragraphHistory(blockId(2)).find(e => e.entry === "change" && e.after === "B");
  if (atB?.entry !== "change") throw new Error("Missing edit");
  const point = changes.find(c => c.citationChanges?.length);
  expect(point).toBeDefined();
  const here = paragraphMoments(player, blockId(2), "B", atB.index);
  const other = paragraphMoments(player, blockId(4), "B", atB.index);
  expect(here?.previous?.text).toBe("A");
  expect(here?.next?.text).toBe("C");
  expect(here?.citations).toEqual([]);
  expect(here?.revisions).toHaveLength(2);
  expect(other?.next?.text).toBe("X");
  expect(other?.citations).toEqual([point!.index]);
});

it("cannot project ambiguous citations or reuse text across a deletion", async () => {
  const player = await real();
  const entries = player.entries.map(e => e.entry === "change" && e.change.citationChanges
    ? { ...e, change: { ...e.change, citationChanges: e.change.citationChanges.map(c => ({ ...c, paragraphId: null })) } } : e);
  expect(paragraphMoments({ ...player, entries }, id, "B", 4)?.citations).toEqual([]);
  const paragraphHistory = () => player.paragraphHistory(id).map(entry => {
    if (entry.entry === "change" && entry.index === 4) return { ...entry, after: null };
    if (entry.entry === "change" && entry.index === 6) return { ...entry, before: null };
    return entry;
  });
  const result = { ...player, paragraphHistory };
  expect(paragraphMoments(result, id, "A", 2)?.next).toBeNull();
  expect(paragraphMoments(result, id, "C", 6)?.previous).toBeNull();
});
