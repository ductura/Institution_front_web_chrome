// The text of footnotes in the verified replay: what each step took out and put in. Invented filler text only.
import { describe, expect, it } from "vitest";

import { changeTexts } from "../../../packages/app/src/host/teacher/n09/panel-model";
import { shownRecord } from "../../../packages/app/src/host/teacher/n09/shown-record";
import { historiesOf, marksOf, railMarksOf } from "../../../packages/app/src/host/teacher/n09/video";
import { changeFinder } from "../../../packages/app/src/host/teacher/work-overview/change-at";
import { buildReplayPlayer, playerOf } from "./replay-player";
import { buildRecordV3, citeAndFootnote, V3_START_JCS } from "./replay-record-v3.fixture";
import { buildRecordV4, typeAtV4, v4Schema, v4Start, V4_START_JCS, v5Schema, type V4RecordedEdit } from "./replay-record-v4.fixture";
import { createBrowserReplayStepsV3, createBrowserReplayStepsV4, createBrowserReplayStepsV5 } from "./replay-steps";
import { buildReplayTimeline, openTimeline, packTimeline } from "./replay-timeline";
import { REVISION_ZERO_V5_JCS } from "../../../packages/editor-core/src/document/document/revision-zero";

const first: string = v4Start.firstChild!.attrs.nodeId;
const SECOND = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const THIRD = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const NOTE = "Sintetična bilješka duža od praga 😀.";
const LENGTH = [...NOTE].length;
const note = (text: string, attrs = {}) => v4Schema.nodes.footnote!.create({ text, ...attrs });
const paste = (edit: Extract<V4RecordedEdit, (...a: never[]) => unknown>): V4RecordedEdit => ({ source: "paste", edit });

async function replay(...edits: V4RecordedEdit[]) {
  const { segments, head } = await buildRecordV4([edits]);
  const record = { startDocument: V4_START_JCS, segments, head, resumeDocuments: {} };
  const player = await buildReplayPlayer(record, createBrowserReplayStepsV4());
  if (!player.ok) throw new Error(player.reason);
  return { record, player };
}
const changesIn = (player: Awaited<ReturnType<typeof replay>>["player"]) => player.entries.flatMap((e) => (e.entry === "change" ? [e.change] : []));
const read = (player: Awaited<ReturnType<typeof replay>>["player"]) => {
  const histories = historiesOf(changesIn(player), player.paragraphHistory);
  return { texts: [...changeTexts(histories)].map(([index, { removed, inserted }]) => [index, removed, inserted]), marks: marksOf(histories).map(({ index, kind, chars, source }) => [index, kind, chars, source]), histories };
};

describe("footnote text in the replay", () => {
  it("counts a footnote put in, edited and taken out, and leaves the paragraph's own text as it is", async () => {
    const { player } = await replay(
      typeAtV4(1, "Prvi red."),
      (s) => s.tr.insert(5, note(NOTE)),
      (s) => s.tr.replaceWith(5, 6, note(NOTE.replace("duža", "dulja"))),
      (s) => s.tr.delete(5, 6),
    );
    const { texts, marks, histories } = read(player);
    expect(texts).toEqual([[1, "", "Prvi red."], [2, "", NOTE], [3, "ž", "lj"], [4, NOTE.replace("duža", "dulja"), ""]]);
    expect(marks).toEqual([[4, "delete", LENGTH + 1, "editor"]]);
    expect(histories.get(first)!.map((e) => e.entry === "change" && [e.before, e.after, e.removed, e.inserted]).slice(1))
      .toEqual(Array.from({ length: 3 }, () => ["Prvi red.", "Prvi red.", "", ""]));
  });

  it("marks a pasted footnote with its whole text, also over an older one", async () => {
    const { player } = await replay(
      paste((s) => s.tr.insert(1, note(NOTE))),
      paste((s) => s.tr.replaceWith(1, 2, note(`${NOTE} Dodatak.`))),
    );
    expect(read(player).marks).toEqual([[1, "paste", LENGTH, "paste"], [2, "paste", LENGTH + 9, "paste"]]);
  });

  it("pairs footnotes that say the same before those that only stand in the same order", async () => {
    const [a, b, added] = ["Prva bilješka.", "Druga bilješka.", "Nova."].map((text) => note(text));
    const { player } = await replay(
      (s) => s.tr.insert(1, [a!, b!]),
      (s) => s.tr.replaceWith(1, 3, [added!, a!, b!]),
      (s) => s.tr.replaceWith(1, 4, [added!, b!]),
      (s) => s.tr.replaceWith(1, 3, [note("Nova!"), b!]),
    );
    expect(read(player).texts).toEqual([[1, "", "Prva bilješka.Druga bilješka."], [2, "", "Nova."], [3, "Prva bilješka.", ""], [4, ".", "!"]]);
  });

  it("keeps the source as recorded: an unattributed footnote is neither pasted nor typed", async () => {
    const { player } = await replay({ source: "unattributed", edit: (s) => s.tr.insert(1, note(NOTE)) });
    const { texts, marks } = read(player);
    expect([texts, marks, changesIn(player)[0]!.source]).toEqual([[[1, "", NOTE]], [], "unattributed"]);
  });

  it("sums the paragraph and its footnote in a mixed step", async () => {
    const { player } = await replay(
      paste((s) => s.tr.insert(1, [v4Schema.text("Red"), note(NOTE), v4Schema.text(" dva")])),
      (s) => s.tr.replaceWith(1, 5, v4Schema.text("Novi")),
    );
    const { marks, histories } = read(player);
    expect(marks[0]).toEqual([1, "paste", 7 + LENGTH, "paste"]);
    expect(marks[1]).toEqual([2, "delete", 3 + LENGTH, "editor"]);
    expect(railMarksOf(histories)).toHaveLength(2);
  });

  it("finds the pasted footnote of a summary line by the length the server counts", async () => {
    const { player } = await replay(typeAtV4(1, "Prvi red."), paste((s) => s.tr.insert(5, note(NOTE))));
    const [from, to] = ["2026-11-02T10:00:00.000Z", "2026-11-02T10:05:00.000Z"];
    const find = changeFinder(player, [{ from, to }]);
    expect(find({ kind: "paste", from, to, characters: LENGTH })).toBe(2);
    expect(find({ kind: "paste", from, to, characters: LENGTH + 1 })).toBeNull();
  });

  it("reads formatted footnotes and footnotes with a citation by their plain text", async () => {
    const run = (text: string, marks: string[] = []) => ({ type: "text", text, marks });
    const source = { id: SECOND, type: "book", authors: [{ kind: "person", family: "Primjerić", given: "Ana" }], year: 2021, title: "Ogledni potoci", place: "Zagreb", publisher: "Ogledna naklada" };
    const citation = { type: "citation", sourceId: SECOND, locator: "14" };
    const { player } = await replay(
      (s) => s.tr.setDocAttribute("sources", [source]),
      paste((s) => s.tr.insert(1, note("Kosi zapis", { content: [run("Kosi", ["italic"]), run(" zapis")] }))),
      (s) => s.tr.replaceWith(1, 2, note("Kosi zapis")),
      (s) => s.tr.insert(2, note(".", { content: [citation, run(".")] })),
    );
    const { texts, marks } = read(player);
    expect(texts).toEqual([[2, "", "Kosi zapis"], [3, "", ""], [4, "", "."]]);
    expect(marks).toEqual([[2, "paste", 10, "paste"]]);
  });

  it("counts a pasted paragraph's footnote once, at the step that names it, and a split moves none", async () => {
    const paragraph = (nodeId: string, ...children: Parameters<typeof v4Schema.nodes.paragraph.create>[1][]) =>
      v4Schema.nodes.paragraph!.create({ nodeId }, children as never);
    const { record, player } = await replay(
      paste((s) => s.tr.insert(s.doc.content.size, [paragraph(SECOND, v4Schema.text("Red"), note(NOTE)), paragraph(THIRD, note("Druga"))])),
      (s) => s.tr.split(4, 1, [{ type: v4Schema.nodes.paragraph!, attrs: { nodeId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee" } }]),
    );
    const own = (p: typeof player) => {
      const { histories } = read(p);
      return [...histories].map(([id, history]) => [id, history.flatMap((e) => (e.entry === "change" && e.footnotes ? [e.footnotes] : []))]);
    };
    const rows = [[SECOND, [{ removed: "", inserted: NOTE }]], [THIRD, [{ removed: "", inserted: "Druga" }]]];
    expect(own(player)).toEqual(expect.arrayContaining(rows));
    expect(read(player).marks.reduce((sum, mark) => sum + (mark[2] as number), 0)).toBe(3 + LENGTH + 5);
    // A step shown with the one before it keeps its footnotes.
    expect(own(shownRecord(player, []).player as typeof player)).toEqual(expect.arrayContaining(rows));

    const timeline = await buildReplayTimeline({ ...record, sessionBreakAboveMinutes: Infinity }, createBrowserReplayStepsV4());
    if (!timeline.ok) throw new Error(timeline.reason);
    const opened = openTimeline(structuredClone(packTimeline(timeline)))!;
    expect(read(playerOf(record, opened)).texts).toEqual(read(player).texts);
  });

  it("replays footnotes of older and newer document forms", async () => {
    const v3 = await buildRecordV3([[citeAndFootnote]]);
    const old = await buildReplayPlayer({ startDocument: V3_START_JCS, segments: v3.segments, head: v3.head, resumeDocuments: {} }, createBrowserReplayStepsV3());
    const v5 = await buildRecordV4([[(s) => s.tr.insert(1, v5Schema.nodes.footnote!.create({ text: NOTE }))]], { version: 5 });
    const now = await buildReplayPlayer({ startDocument: REVISION_ZERO_V5_JCS, segments: v5.segments, head: v5.head, resumeDocuments: {} }, createBrowserReplayStepsV5());
    if (!old.ok || !now.ok) throw new Error("replay");
    expect(read(old).texts.at(-1)).toEqual([expect.any(Number), "", "Sintetična bilješka."]);
    expect(read(now).texts).toEqual([[1, "", NOTE]]);
  });
});
