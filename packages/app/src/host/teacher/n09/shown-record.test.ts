import type { EditorState } from "@tiptap/pm/state";
import type { Transform } from "@tiptap/pm/transform";
import { describe, expect, it } from "vitest";

import type { ReplaySession } from "@/client/replay";
import { buildReplayPlayer, type ReplayPlayer, type ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { evidenceOf } from "./evidence";
import { eventMessages } from "./event.messages.hr";
import { createBrowserReplayStepsV1, createBrowserReplayStepsV3, createBrowserReplayStepsV4 } from "@/client/replay-record/replay-steps";
import { BLOCK_A, BLOCK_D, buildRecord, jcsOf, recordSchema, sha, startNode, type RecordSegmentPlan } from "@/client/replay-record/replay-record.fixture";
import { buildRecordV3, typeAt, V3_SOURCE, V3_START_JCS } from "@/client/replay-record/replay-record-v3.fixture";
import { buildRecordV4, V4_START_JCS, v4Schema } from "@/client/replay-record/replay-record-v4.fixture";
import { replayBlocks } from "@/components/replay/replay-view";

import { replayEntry } from "../../shared/replay-entry/entry";
import { changeLink } from "./copy-link";
import { blockStep } from "./block-step";
import { enterAt, splitWith } from "./enter.fixture";
import { sourceEvents } from "./made/SourceHistory";
import { sessionSpans } from "./model";
import { shownRecord } from "./shown-record";
import { replayStart } from "./start";

type Player = Extract<ReplayPlayer, { ok: true }>;
type Edit = (tr: Transform) => void;
const paragraph = recordSchema.nodes.paragraph!;
const BLOCK_E = "aaaaaaaa-0000-4000-8000-000000000005";
const END_OF_A = 1 + startNode.firstChild!.content.size;
/** Enter, as the editor records it: the split, then the identifier of the new paragraph. */
const enter = (tr: Transform, at = END_OF_A) => { enterAt(tr, at, BLOCK_D); };
const type = (text: string, at: number): Edit => (tr) => { tr.insert(at, recordSchema.text(text)); };
/** The identifier of the empty paragraph after the first one is written over. */
const renamed: Edit = (tr) => { tr.setNodeAttribute(END_OF_A + 1, "nodeId", BLOCK_E); };

async function read(plans: RecordSegmentPlan[], resumeDocuments: Record<string, string> = {}): Promise<Player> {
  const record = buildRecord(startNode, plans);
  const player = await buildReplayPlayer({ startDocument: jcsOf(startNode), segments: record.segments, head: record.head, resumeDocuments }, createBrowserReplayStepsV1());
  if (!player.ok) throw new Error(player.reason);
  return player;
}
const plan = (at: string, ...edits: Edit[]): RecordSegmentPlan => ({ at, events: edits.map((edit) => ({ edit })) });
const session = (number: number, firstIndex: number, lastIndex: number): ReplaySession => ({ number, firstIndex, lastIndex, startedAt: `2026-10-2${number}T10:00:00.000Z`, endedAt: `2026-10-2${number}T10:30:00.000Z` });
/** A record of identifier steps alone, whatever the checks of a real one would say; step 1 writes over the start. */
function standIn(steps: readonly Partial<ReplayPlayerChange>[], gaps: readonly number[] = []): Player {
  const document = (i: number) => ({ type: "doc", content: [{ type: "paragraph", attrs: { nodeId: `block-${i}` } }] });
  const entries = steps.flatMap((step, i) => [
    ...(gaps.includes(i + 1) ? [{ entry: "gap", gap: "resumed", beforeIndex: i + 1 }] : []),
    { entry: "change", change: { index: i + 1, kind: "structure", source: "editor", evidenceKind: "observed", blockIds: ["x"], segment: 0, ...step } },
  ]);
  return { ok: true, total: steps.length, end: "complete", entries, documentAt: document, documentBefore: (i: number) => document(i - 1),
    paragraphHistory: () => steps.map((_, i) => ({ entry: "change", index: i + 1, before: null, after: "", removed: "", inserted: "" })) } as unknown as Player;
}
const changesOf = (player: Player) => player.entries.flatMap((e) => (e.entry === "change" ? [e.change] : []));

describe("a step that only writes an identifier", () => {
  it("does not extend the first step's evidence label to a mixed group or restore it on the next join", () => {
    const record = standIn([{}, { evidenceKind: "imported" }, {}]);
    const shown = shownRecord(record, []);
    expect(shown.player.total).toBe(1);
    expect(changesOf(shown.player)[0]).not.toHaveProperty("evidenceKind");
    expect(evidenceOf(changesOf(shown.player)[0]!)).toEqual(["observed", "imported"]);
    expect(eventMessages.level(evidenceOf(changesOf(shown.player)[0]!))).toBe("Više razina dokaza: opaženo, uvezeno. U ovom zapisu nema podataka o nastanku sadržaja prije uvoza.");
    expect(changesOf(record).map(c => c.evidenceKind)).toEqual(["observed", "imported", "observed"]);
    expect(changesOf(shownRecord(standIn([{}, {}]), []).player)[0]?.evidenceKind).toBe("observed");
  });

  it("names the recorded level of a partly recorded group and says the rest has none", () => {
    const shown = shownRecord(standIn([{}, { evidenceKind: undefined }]), []);
    expect(eventMessages.level(evidenceOf(changesOf(shown.player)[0]!))).toBe("Više razina dokaza: opaženo; za dio izmjena razina nije zabilježena.");
    const none = shownRecord(standIn([{ evidenceKind: undefined }, { evidenceKind: undefined }]), []);
    expect(eventMessages.level(evidenceOf(changesOf(none.player)[0]!))).toBe("Razina dokaza nije zabilježena.");
  });

  it("keeps a different device minute visible even for changes received in the same minute", () => {
    const arrival = { recorded: "2026-10-12T08:02:00.000Z", received: "2026-10-12T14:30:00.000Z", late: false };
    const marks = [arrival, { ...arrival, received: "2026-10-12T14:31:00.000Z" }, arrival,
      { ...arrival, late: true }, { ...arrival, late: true, recorded: "2026-10-12T08:03:00.000Z" }];
    const record = standIn(marks.map((mark, segment) => ({ arrival: mark, segment })));
    expect(changesOf(shownRecord(record, []).player).map(change => change.arrival)).toEqual(marks);
  });

  it("returns both readers to the copied change after a grouped step and a later segment", async () => {
    const record = await read([
      plan("10:00", type("X", 1), (tr) => enter(tr, END_OF_A + 1)),
      plan("10:01", type("n", END_OF_A + 3), type("o", END_OF_A + 4)),
    ]);
    const { player, shownOf, stepOf } = shownRecord(record, [session(1, 0, 1)]);
    const changes = changesOf(record);
    for (const role of ["teacher", "student"] as const) {
      // The address names the original step, not the slider label.
      const at = { origin: "https://example.org", pathname: "/r", search: "?predano=2" };
      const link = new URL(changeLink(at, stepOf(3)));
      expect(link.searchParams.get("predano")).toBe("2");
      expect(link.searchParams.get("promjena")).toBe("4");
      const { target } = replayEntry(link.search, "/w", role);
      expect(replayStart(target, changes.slice(0, 3), [])).toBeNull();
      const start = replayStart(target, changes, []);
      expect(shownOf(start!.index)).toBe(3);
      expect(player.documentAt(3)).toEqual(record.documentAt(4));
    }
  });

  it("is shown with the change before it, and the numbers after it follow on", async () => {
    const record = await read([plan("10:00", type("X", 1), (tr) => enter(tr, END_OF_A + 1), type("n", END_OF_A + 3), type("o", END_OF_A + 4))]);
    expect(record.total).toBe(5);
    const { player, shownOf, stepOf } = shownRecord(record, [session(1, 0, 0)]);
    expect(player.total).toBe(4);
    expect(changesOf(player).map((c) => c.index)).toEqual([1, 2, 3, 4]);
    expect([0, 1, 2, 3, 4, 5].map(shownOf)).toEqual([0, 1, 2, 2, 3, 4]);
    expect([0, 1, 2, 3, 4].map(stepOf)).toEqual([0, 1, 2, 4, 5]);
    // The paper after the change has the identifier in it; before it, nothing of the change.
    expect(player.documentAt(2)).toEqual(record.documentAt(3));
    expect(player.documentBefore(2)).toEqual(record.documentBefore(2));
    expect(player.documentAt(4)).toEqual(record.documentAt(5));
    expect(player.documentAt(0)).toEqual(record.documentAt(0));
    expect(replayBlocks(player.documentAt(2))!.map((node) => node.id)[1]).toBe(BLOCK_D);
    expect(() => player.documentAt(5)).toThrow();
    // The new paragraph's own history begins with the change that made it.
    expect(changesOf(player)[1]!.blockIds).toEqual([BLOCK_A, BLOCK_D]);
    expect(player.paragraphHistory(BLOCK_D).flatMap((e) => (e.entry === "change" ? [[e.index, e.before, e.after]] : []))).toEqual([[2, null, ""], [3, "", "n"], [4, "n", "no"]]);
    expect(player.paragraphHistory(BLOCK_D)).toBe(player.paragraphHistory(BLOCK_D));
  });

  it("leaves the record itself as it is, and a record without such a step is not wrapped at all", async () => {
    const record = await read([plan("10:00", enter)]);
    const before = JSON.stringify([record.total, record.entries, record.paragraphHistory(BLOCK_D)]);
    shownRecord(record, []);
    expect(JSON.stringify([record.total, record.entries, record.paragraphHistory(BLOCK_D)])).toBe(before);
    const typed = await read([plan("10:00", type("X", 1))]);
    expect(shownRecord(typed, []).player).toBe(typed);
  });

  it("cannot be the first step of a session in a checked record: only a new block has no identifier yet", async () => {
    await expect(read([plan("10:00", enter), plan("11:00", renamed)])).rejects.toThrow("step_failed");
  });

  it("is never joined over the border of a session, over a gap or as the first step, should one ever stand there", () => {
    // Three new blocks get their identifiers one after another, in the segments 0, 1 and 1.
    const steps = [{ segment: 0 }, { segment: 1 }, { segment: 1 }];
    const total = (sessions: readonly ReplaySession[], gaps: number[] = []) => {
      const { player } = shownRecord(standIn(steps, gaps), sessions);
      return [player.total, sessionSpans(sessions, changesOf(player)).map((s) => [s.first, s.last])];
    };
    expect(total([session(1, 0, 1)])).toEqual([1, [[1, 1]]]);
    expect(total([session(1, 0, 0), session(2, 1, 1)])).toEqual([2, [[1, 1], [2, 2]]]);
    expect(total([session(1, 0, 1)], [3])).toEqual([2, [[1, 2]]]);
    expect(total([session(1, 0, 1)], [1])).toEqual([1, [[1, 1]]]);
  });
  it("moves a gap of the record with its change", async () => {
    const other = startNode.type.create(startNode.attrs, startNode.content.replaceChild(0, paragraph.create({ nodeId: BLOCK_A }, recordSchema.text("Drugi tekst."))));
    const record = await read([plan("10:00", enter), { ...plan("10:05", type("Y", 1)), from: other }], { [sha(jcsOf(other))]: jcsOf(other) });
    const { player } = shownRecord(record, [session(1, 0, 1)]);
    expect(player.entries.map((e) => (e.entry === "gap" ? ["gap", e.beforeIndex] : ["change", e.change.index]))).toEqual([["gap", 1], ["change", 1], ["gap", 2], ["change", 2]]);
    expect(player.documentBefore(2)).toEqual(record.documentBefore(3));
    expect(player.paragraphHistory(BLOCK_A).filter((e) => e.entry === "gap").map((e) => (e.entry === "gap" ? e.beforeIndex : 0))).toEqual([1, 2]);
  });
});

/** Freezes everything the adapter is given, so a write to the record would throw. */
function frozen<T>(value: T): T {
  if (typeof value !== "object" || value === null || Object.isFrozen(value)) return value;
  Object.freeze(value);
  Object.values(value).forEach(frozen);
  return value;
}
const everything = (record: Player) => JSON.stringify([record.total, record.entries, Array.from({ length: record.total + 1 }, (_, i) => record.documentAt(i)),
  [...new Set(changesOf(record).flatMap((c) => c.blockIds))].map((id) => record.paragraphHistory(id))]);

/** What must hold for every record and every way of joining: the shown changes are the record's steps, only read together. */
function losesNothing(record: Player, sessions: readonly ReplaySession[]) {
  const before = everything(record);
  frozen(record.entries);
  const { player, shownOf, stepOf } = shownRecord(record, sessions);
  const steps = changesOf(record);
  const shown = changesOf(player);
  expect(shown.map((c) => c.index)).toEqual(Array.from({ length: player.total }, (_, i) => i + 1));
  // Each step stands in exactly one shown change, in the record's order, and every shown change begins with a step of its own.
  const held = shown.map((c) => steps.filter((step) => step.index >= stepOf(c.index) && step.index < (c.index === player.total ? record.total + 1 : stepOf(c.index + 1))));
  expect(held.flat().map((step) => step.index)).toEqual(steps.map((step) => step.index));
  held.forEach((group, i) => {
    const change = shown[i]!;
    expect(group.map((step) => shownOf(step.index))).toEqual(group.map(() => change.index));
    // The row carries all that its first step says and every paragraph its steps touched; the others are identifiers alone.
    expect(change).toEqual({ ...group[0], index: change.index, blockIds: [...new Set(group.flatMap((step) => step.blockIds))] });
    expect(group.slice(1).every((step) => step.kind === "structure" && step.segment >= group[0]!.segment)).toBe(true);
    // The paper before the row and after it is the record's own paper before its first and after its last step.
    expect(player.documentBefore(change.index)).toEqual(record.documentBefore(group[0]!.index));
    expect(player.documentAt(change.index)).toEqual(record.documentAt(group[group.length - 1]!.index));
    // An old link to any of the steps opens this row, and the link the row gives names a step it holds.
    for (const step of group) expect(shownOf(replayStart({ kind: "step", index: step.index }, steps, [])!.index)).toBe(change.index);
    expect(shownOf(stepOf(change.index))).toBe(change.index);
  });
  // The work ends with the same text, and what was typed and taken out is the same, piece by piece.
  expect(player.documentAt(player.total)).toEqual(record.documentAt(record.total));
  const said = (p: Player, id: string) => p.paragraphHistory(id).flatMap((e) => (e.entry === "change" && (e.inserted !== "" || e.removed !== "") ? [[e.removed, e.inserted]] : []));
  for (const id of new Set(steps.flatMap((c) => c.blockIds))) expect(said(player, id)).toEqual(said(record, id));
  expect(player.entries.filter((e) => e.entry === "gap")).toHaveLength(record.entries.filter((e) => e.entry === "gap").length);
  expect(everything(record)).toBe(before);
  return [record.total, player.total];
}

describe("nothing of the record is lost by showing steps together", () => {
  const E = END_OF_A;
  it("with typing, two Enters in a row, a format and a second session", async () => {
    const twice: Edit = (tr) => { enter(tr, E + 1); enterAt(tr, E + 3, BLOCK_E); };
    const record = await read([
      plan("10:00", type("X", 1), twice, type("no", E + 3)),
      plan("11:00", (tr) => { tr.addMark(1, 4, recordSchema.marks.bold!.create()); }, type("Y", 1)),
    ]);
    expect(losesNothing(record, [session(1, 0, 0), session(2, 1, 1)])).toEqual([8, 6]);
  });

  it("when a session, a segment or the whole record ends with such a step, as a submitted version may", async () => {
    const record = await read([plan("10:00", type("X", 1)), plan("10:10", (tr) => enter(tr, E + 1))]);
    expect(losesNothing(record, [session(1, 0, 1)])).toEqual([3, 2]);
    const { player, shownOf } = shownRecord(record, [session(1, 0, 1)]);
    // The version ends with the identifier; its mark stands on the last row, and its link opens that row.
    expect(shownOf(record.total)).toBe(player.total);
    expect(shownOf(replayStart({ kind: "revision", revision: 2 }, changesOf(record), [])!.index)).toBe(player.total);
  });

  it("when the record begins with an identifier, and when several stand one after another", () => {
    const steps = [{}, {}, {}, {}, {}];
    expect(losesNothing(standIn(steps), [session(1, 0, 0)])).toEqual([5, 1]);
    // The first of all has nothing before it and stays a row of its own; so does the first of a session.
    const two = [{ segment: 0 }, { segment: 0 }, { segment: 1 }, { segment: 1 }, { segment: 1 }];
    expect(losesNothing(standIn(two), [session(1, 0, 0), session(2, 1, 1)])).toEqual([5, 2]);
    expect(losesNothing(standIn(two, [4]), [session(1, 0, 0), session(2, 1, 1)])).toEqual([5, 3]);
  });

  it("when a mark of the record stands on such a step: the mark keeps a row of its own", () => {
    const restore = { revision: 7, restoredFromRevision: 3 };
    expect(losesNothing(standIn([{}, { restore }, {}]), [])).toEqual([3, 2]);
    const { player, shownOf } = shownRecord(standIn([{}, { restore }, {}]), []);
    expect(changesOf(player)[1]!.restore).toEqual(restore);
    expect([1, 2, 3].map(shownOf)).toEqual([1, 2, 2]);
  });
});

describe("the sources of a work written in another order", () => {
  it("are one change that names only the source that came back, and nothing around it is joined", async () => {
    const [a, b, c] = ["a", "b", "c"].map((letter) => ({ ...V3_SOURCE, id: `${letter.repeat(8)}-aaaa-4aaa-8aaa-aaaaaaaaaaaa` }));
    const list = (...sources: unknown[]) => (s: EditorState) => s.tr.setDocAttribute("sources", sources);
    const { segments, head } = await buildRecordV3([[list(a, b, c)], [list(b, c), list(a, b, c), typeAt(1, "A")], [list(c, b, a)]]);
    const record = await buildReplayPlayer({ startDocument: V3_START_JCS, segments, head, resumeDocuments: {} }, createBrowserReplayStepsV3());
    if (!record.ok) throw new Error(record.reason);
    const { player, shownOf, stepOf } = shownRecord(record, []);
    // Three added, one removed, five steps for the undo, one typed, and six for the reversed list.
    expect([record.total, player.total]).toEqual([16, 7]);
    expect(changesOf(player).map((change) => change.sourceChanges)).toEqual([
      { added: [a!.id], removed: [] }, { added: [b!.id], removed: [] }, { added: [c!.id], removed: [] },
      { added: [], removed: [a!.id] }, { added: [a!.id], removed: [] }, undefined, undefined,
    ]);
    expect(sourceEvents(record, shownOf).map((e) => [e.source, e.added, e.index])).toEqual([
      [a!.id, true, 1], [b!.id, true, 2], [c!.id, true, 3], [a!.id, false, 4], [a!.id, true, 5],
    ]);
    expect([5, 6, 7].map(stepOf)).toEqual([5, 10, 11]);
    expect(player.documentBefore(5)).toEqual(record.documentAt(4));
    expect(player.documentAt(5)).toEqual(record.documentAt(9));
    expect(player.documentAt(7)).toEqual(record.documentAt(16));
  });
});

describe("what is not joined", () => {
  const total = async (...edits: Edit[]) => {
    const record = await read([plan("10:00", ...edits)]);
    return [record.total, shownRecord(record, []).player.total];
  };
  const A = { nodeId: BLOCK_A };

  it("a real format, another kind of block and another level", async () => {
    expect(await total(type("X", 1), (tr) => { tr.addMark(1, 5, recordSchema.marks.bold!.create()); })).toEqual([2, 2]);
    expect(await total(type("X", 1), (tr) => { tr.setBlockType(1, 2, recordSchema.nodes.heading!, { ...A, level: 2 }); })).toEqual([2, 2]);
    expect(await total(type("X", 1), (tr) => { tr.setBlockType(1, 2, recordSchema.nodes.heading!, { ...A, level: 1 }); }, (tr) => { tr.setBlockType(1, 2, recordSchema.nodes.heading!, { ...A, level: 3 }); })).toEqual([3, 3]);
  });

  it("Enter inside or before a text, which the record reads as text moved", async () => {
    expect(await total(type("X", 1), (tr) => enter(tr, 4))).toEqual([3, 3]);
    expect(await total(type("X", 1), (tr) => enter(tr, 1))).toEqual([3, 3]);
  });

  it("a paragraph that came with its text: the record counts that text with the identifier", async () => {
    const { segments, head } = await buildRecordV4([[(state) => {
      const tr = state.tr; splitWith(tr, state.doc.content.size - 1, BLOCK_D);
      return tr.insertText("Novi", tr.doc.content.size - 1);
    }]]);
    const record = await buildReplayPlayer({ startDocument: V4_START_JCS, segments, head, resumeDocuments: {} }, createBrowserReplayStepsV4());
    if (!record.ok) throw new Error(record.reason);
    expect([record.total, shownRecord(record, []).player.total]).toEqual([3, 3]);
    expect(record.paragraphHistory(BLOCK_D).map((e) => (e.entry === "change" ? [e.index, e.inserted] : null))).toEqual([[3, "Novi"]]);
  });

  it("a second new paragraph and a paragraph taken out", async () => {
    // Two Enters are two changes, each with its own identifier.
    const twice: Edit = (tr) => { enter(tr); enterAt(tr, END_OF_A + 2, BLOCK_E); };
    expect(await total(twice)).toEqual([4, 2]);
    expect(await total(enter, (tr) => { tr.delete(END_OF_A + 1, END_OF_A + 3); })).toEqual([3, 2]);
  });

  it("a step that says something of its own", () => {
    const make = (lead: Partial<ReplayPlayerChange>, step: Partial<ReplayPlayerChange>): number => shownRecord(standIn([lead, step]), []).player.total;

    const suggestion = { beforeRevision: 3, authorRole: "teacher" } as const;
    expect(make({}, {})).toBe(1);
    expect(make({}, { restore: { revision: 7, restoredFromRevision: 3 } })).toBe(2);
    expect(make({}, { resolution: { conflictBaseRevision: 2 } })).toBe(2);
    expect(make({}, { stepsNotReceived: true })).toBe(2);
    expect(make({}, { suggestion })).toBe(2);
    expect(make({ suggestion: { ...suggestion, beforeRevision: 2 } }, { suggestion })).toBe(2);
    expect(make({ suggestion }, { suggestion })).toBe(1);
    expect(make({}, { studio: "continuation" })).toBe(2);
    expect(make({ studio: "insert" }, { studio: "continuation" })).toBe(1);
  });
});

describe("blockStep and identifiers", () => {
  const doc = (...content: object[]) => ({ type: "doc", content });
  const p = (nodeId: string | null, attrs: object = {}, content?: object[]) => ({ type: "paragraph", attrs: { nodeId, ...attrs }, ...(content && { content }) });

  it("is certain only when identifiers of blocks are all that differs", () => {
    expect(blockStep(doc(p(null)), doc(p("a")))).toBe("identifier");
    expect(blockStep(doc(p("a")), doc(p("a")))).toBe("same");
    expect(blockStep(doc(p(null, { align: "left" })), doc(p("a", { align: "center" })))).toBe("other");
    expect(blockStep(doc(p(null)), doc(p("a", { indent: 1 })))).toBe("other");
    expect(blockStep(doc({ type: "bulletItem", attrs: { nodeId: null, level: 0 } }), doc({ type: "bulletItem", attrs: { nodeId: "a", level: 1 } }))).toBe("other");
    // An identifier inside the text names something else than the block.
    const inline = (nodeId: string) => [{ type: "crossReference", attrs: { nodeId } }];
    expect(blockStep(doc(p(null, {}, inline("x"))), doc(p("a", {}, inline("y"))))).toBe("other");
    const marked = (type: string) => [{ type: "text", text: "a", marks: [{ type }] }];
    expect(blockStep(doc(p(null, {}, marked("bold"))), doc(p("a", {}, marked("italic"))))).toBe("other");
    expect(blockStep(doc(p(null, {}, marked("bold"))), doc(p("a", {}, [{ type: "text", text: "a" }])))).toBe("other");
    // A field no node of the editor has is not certain.
    expect(blockStep(doc({ ...p(null), more: 1 }), doc({ ...p("a"), more: 1 }))).toBe("other");
  });
});

describe("what opens the replay", () => {
  it("keeps every old link: a step shown with another opens that change", async () => {
    const record = await read([plan("10:00", type("X", 1)), plan("10:10", (tr) => enter(tr, END_OF_A + 1)), plan("10:20", type("n", END_OF_A + 3))]);
    const { player, shownOf } = shownRecord(record, []);
    const steps = changesOf(record);
    const open = (target: Parameters<typeof replayStart>[0]) => { const found = replayStart(target, steps, []); return found && shownOf(found.index); };
    expect(record.total).toBe(4);
    expect(player.total).toBe(3);
    expect([0, 1, 2, 3, 4, 5].map((index) => open({ kind: "step", index }))).toEqual([0, 1, 2, 2, 3, null]);
    // The second version ends with the identifier, the paragraph's own last change is its first letter.
    expect([1, 2, 3].map((revision) => open({ kind: "revision", revision }))).toEqual([1, 2, 3]);
    expect(open({ kind: "paragraph", id: BLOCK_D })).toBe(3);
  });
});
