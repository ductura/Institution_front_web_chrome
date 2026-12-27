// The text of table cells in the verified replay: what each step took out and put in. Invented filler text only.
import { describe, expect, it } from "vitest";

import { changeTexts, groupChanges } from "../../../packages/app/src/host/teacher/n09/panel-model";
import { shownRecord } from "../../../packages/app/src/host/teacher/n09/shown-record";
import { historiesOf, marksOf, sessionPieces } from "../../../packages/app/src/host/teacher/n09/video";
import { changedParagraphs, groupWords } from "../../../packages/app/src/host/teacher/n09/whole-word";
import { changeFinder } from "../../../packages/app/src/host/teacher/work-overview/change-at";
import { REVISION_ZERO_V5_JCS } from "../../../packages/editor-core/src/document/document/revision-zero";
import { mergeCells } from "@/components/editor/rich/table-image/table-ops";
import { buildReplayPlayer, playerOf } from "./replay-player";
import { buildRecordV4, typeAtV4, V4_START_JCS, type V4Edit, type V4RecordedEdit } from "./replay-record-v4.fixture";
import { createBrowserReplayStepsV4, createBrowserReplayStepsV5 } from "./replay-steps";
import { buildReplayTimeline, openTimeline, packTimeline } from "./replay-timeline";

const TABLE = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const OTHER = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const GRID = [["Grad", "Broj"], ["", ""]];
const LOOK = { header: true, stripes: false, landscape: false };
type Attrs = Record<string, unknown>;

/** The table's place: the first top-level table with the id, or the first one. */
const placeOf = (doc: Parameters<V4Edit>[0]["doc"]) => {
  let at = -1;
  doc.forEach((node, pos) => { if (at < 0 && node.type.name === "table") at = pos; });
  return at;
};
const put = (rows: string[][], attrs: Attrs = {}): V4Edit => (s) => s.tr.insert(s.doc.content.size, s.schema.nodes.table!.create({ ...LOOK, nodeId: TABLE, rows, ...attrs }));
/** The table written again in its place, as the editor writes a change of a cell. */
const write = (rows: string[][], attrs: Attrs = {}): V4Edit => (s) => {
  const at = placeOf(s.doc);
  return s.tr.replaceWith(at, at + 1, s.schema.nodes.table!.create({ ...s.doc.nodeAt(at)!.attrs, rows, ...attrs }));
};
/** The same for a table at the start of the document: the new one before it, the old one out, and the old id given to the new one. */
const rewriteFirst = (rows: string[][], id = TABLE): V4Edit => (s) =>
  s.tr.insert(0, s.schema.nodes.table!.create({ ...s.doc.nodeAt(0)!.attrs, nodeId: null, rows })).delete(1, 2).setNodeAttribute(0, "nodeId", id);
const drop: V4Edit = (s) => s.tr.delete(placeOf(s.doc), placeOf(s.doc) + 1);
const paste = (edit: V4Edit): V4RecordedEdit => ({ source: "paste", edit });

const CITIES = [["Grad", "Broj"], ["Split", "tri"], ["Pula", "sedam"], ["Zadar", "devet"]];
const NOTHING = ["", ""];

async function replay(version: 4 | 5, ...edits: V4RecordedEdit[]) {
  const { segments, head } = await buildRecordV4([edits], { version });
  const record = { startDocument: version === 5 ? REVISION_ZERO_V5_JCS : V4_START_JCS, segments, head, resumeDocuments: {} };
  const steps = version === 5 ? createBrowserReplayStepsV5 : createBrowserReplayStepsV4;
  const player = await buildReplayPlayer(record, steps());
  if (!player.ok) throw new Error(player.reason);
  return { record, player, steps };
}
type Player = Awaited<ReturnType<typeof replay>>["player"];
const read = (player: Player) => {
  const changes = player.entries.flatMap((e) => (e.entry === "change" ? [e.change] : []));
  const histories = historiesOf(changes, player.paragraphHistory);
  return { changes, histories, texts: [...changeTexts(histories)].sort(([a], [b]) => a - b).map(([, { removed, inserted }]) => [removed, inserted]) };
};
const textsOf = async (...edits: V4RecordedEdit[]) => read((await replay(4, ...edits)).player).texts;

describe.each([4, 5] as const)("cell text in the replay of a work of form v%i", (version) => {
  it("counts only what a cell gained and lost, and leaves the block's own text empty", async () => {
    const { player } = await replay(version, put(GRID), write([["Grad", "Broj"], ["Zagreb", ""]]), write([["Grad", "Broj"], ["Zadar", ""]]),
      paste(write([["Grad", "Broj"], ["Zadar i okolica 😀", ""]])), write([["Grad", "Broj"], ["", ""]]), drop);
    const { texts, histories } = read(player);
    expect(texts).toEqual([["", "GradBroj"], ["", "Zagreb"], ["greb", "dar"], ["", " i okolica 😀"], ["Zadar i okolica 😀", ""], ["GradBroj", ""]]);
    expect(marksOf(histories).map(({ kind, chars, source }) => [kind, chars, source])).toEqual([["paste", 12, "paste"]]);
    expect(histories.get(TABLE)!.every((e) => e.entry === "change" && e.removed + e.inserted + (e.before ?? "") + (e.after ?? "") === "" && !e.footnotes)).toBe(true);
  });

  it("reads a table at the start of the document, written again as a new one with the old id, as one edit", async () => {
    const { player } = await replay(version, (s) => s.tr.insert(0, s.schema.nodes.table!.create({ ...LOOK, nodeId: TABLE, rows: GRID })),
      rewriteFirst([["Grad", "Broj"], ["S", ""]]), paste(rewriteFirst([["Grad", "Broj"], ["Split", ""]])));
    const changed = (texts: string[][]) => texts.filter(([removed, inserted]) => removed !== "" || inserted !== "");
    const rows = [["", "GradBroj"], ["", "S"], ["", "plit"]];
    expect(changed(read(player).texts)).toEqual(rows);
    expect(changed(read(shownRecord(player, []).player as Player).texts)).toEqual(rows);
  });

  it("counts the texts of two cells that changed places when no whole row or column moved, and all pasted text", async () => {
    const swapped = [CITIES[0]!, ["Pula", "tri"], ["Split", "sedam"], CITIES[3]!];
    const start = ["", CITIES.flat().join("")];
    const both = ["SplitPula", "PulaSplit"];
    expect(read((await replay(version, put(CITIES), paste(write(swapped)))).player).texts).toEqual([start, both]);
    expect(read((await replay(version, put(CITIES), write(swapped))).player).texts).toEqual([start, both]);
    // Pasted over the same grid, a row that says what another one said is new text all the same.
    expect(read((await replay(version, put([["Split"], ["Pula"]]), paste(write([["Pula"], ["Split"]])))).player).texts).toEqual([["", "SplitPula"], both]);
  });

  it("counts only the spaces when cells with spaces at their edges are merged", async () => {
    const all = (...cells: string[]) => {
      const { rows, merges } = mergeCells({ ...LOOK, rows: [cells] }, { row: 0, column: 0, rowSpan: 1, columnSpan: 3 });
      return write(rows, { merges });
    };
    const merge = async (...cells: string[]) => read((await replay(version, put([cells]), all(...cells))).player).texts[1];
    // The space at the edge went and the one between the texts came: the same space.
    expect(await merge("Split ", "tri", "")).toEqual(NOTHING);
    expect(await merge("Split", "tri", "")).toEqual(["", " "]);
    expect(await merge("  Split ", " tri", "")).toEqual(["   ", ""]);
    // Undoing it brings the same spaces back.
    const { player } = await replay(version, put([["Split  ", "tri", ""]]), all("Split  ", "tri", ""), write([["Split  ", "tri", ""]], { merges: null }));
    expect(read(player).texts.slice(1)).toEqual([[" ", ""], ["", " "]]);
  });
});

describe("cell text in the replay", () => {
  it("counts another table put in the place of the first one as new", async () => {
    const texts = await textsOf((s) => s.tr.insert(0, s.schema.nodes.table!.create({ ...LOOK, nodeId: TABLE, rows: GRID })), rewriteFirst([["Grad", "Broj"], ["S", ""]], OTHER));
    expect(texts.filter((row) => row.join("") !== "")).toEqual([["", "GradBroj"], ["GradBroj", ""], ["", "GradBrojS"]]);
  });

  it("moves the cells of a row or a column that is added or taken out, and counts only its own text", async () => {
    const three = [["Grad", "Broj"], ["Split", "3"], ["Pula", "3"]];
    expect(await textsOf(put(three), write([three[0]!, ["", ""], three[1]!, three[2]!]), write([three[0]!, three[2]!]), write([["Broj"], ["3"]]),
      write([["Mjesto", "Broj"], ["", "3"]]), write([["Mjesto", "Broj"], ["", "3"], ["Rab", "7"]])))
      .toEqual([["", "GradBrojSplit3Pula3"], ["", ""], ["Split3", ""], ["GradPula", ""], ["", "Mjesto"], ["", "Rab7"]]);
    // A cell that only moved is not compared with the one that came to its place.
    expect(await textsOf(put([["mačka"]]), write([["mrak"], ["mačka"]]))).toEqual([["", "mačka"], ["", "mrak"]]);
    // Text that went is told also when as much came in the same step.
    expect(await textsOf(put([["abc", "de"]]), write([["xyzw"], ["de"]]))).toEqual([["", "abcde"], ["abc", "xyzw"]]);
  });

  it("does not count the text of merged and split cells twice", async () => {
    const merges = [{ row: 0, column: 0, rowSpan: 1, columnSpan: 2 }];
    const joined = [["Grad Broj", ""], ["", ""]];
    expect(await textsOf(put(GRID), write(joined, { merges }), write(joined, { merges: null }), write(joined, { merges }), write(GRID, { merges: null })))
      .toEqual([["", "GradBroj"], ["", " "], ["", ""], ["", ""], [" ", ""]]);
  });

  it("counts neither the title and the source of the table nor its look", async () => {
    expect(await textsOf(put(GRID, { title: "Gradovi", source: "Izrada autora" }), write(GRID, { title: "Mjesta" }), write(GRID, { stripes: true })))
      .toEqual([["", "GradBroj"], ["", ""], ["", ""]]);
  });

  it("keeps the source as recorded, and finds a paste by the length the server counts", async () => {
    const { player } = await replay(4, { source: "unattributed", edit: put(GRID) }, paste(write([["Grad", "Broj"], ["Split", ""]])), typeAtV4(1, "Red."));
    const { changes, histories } = read(player);
    expect(changes.map((c) => c.source)).toEqual(["unattributed", "unattributed", "paste", "editor"]);
    expect(marksOf(histories).map(({ index, chars }) => [index, chars])).toEqual([[3, 5]]);
    const [from, to] = ["2026-11-02T10:00:00.000Z", "2026-11-02T10:05:00.000Z"];
    const find = changeFinder(player, [{ from, to }]);
    expect(find({ kind: "paste", from, to, characters: 5 })).toBe(3);
    expect(find({ kind: "paste", from, to, characters: 13 })).toBeNull();
  });

  it("reads letters typed in cells as words, and words of two cells apart", async () => {
    const cells = ["Z", "Za", "Zad", "Zadar"].map((word) => write([["Grad", "Broj"], [word, ""]]));
    const { player } = await replay(4, typeAtV4(1, "Red."), put(GRID), ...cells, write([["Grad", "Broj"], ["Zadar", "7"]]), write([["Grad", "Broj"], ["Zada", "7"]]), write([["Grad", "Broj"], ["Zad", "7"]]), drop);
    const { changes, histories } = read(player);
    const words = changedParagraphs(histories);
    const groups = groupChanges(changes, changeTexts(histories), []);
    expect(groups.map((g) => [g.kind, g.first, g.last, groupWords(g, g.last, words)])).toEqual([
      ["type", 1, 1, { removed: "", inserted: "Red.", left: "" }],
      ["format", 2, 2, { removed: "", inserted: "", left: "" }],
      ["type", 3, 8, { removed: "", inserted: "Grad Broj Zadar 7", left: "" }],
      ["delete", 9, 11, { removed: "Zadar Grad Broj 7", inserted: "", left: "" }],
    ]);
    expect(sessionPieces(histories, [], 4, 8).map((p) => p.kind !== "gap" && [p.text, p.apart])).toEqual([["Zadar", false], ["7", true]]);
  });

  it("gives the same after packing", async () => {
    const { record, player, steps } = await replay(4, put(GRID), write([["Grad", "Broj"], ["Split", "3"]]), drop);
    const timeline = await buildReplayTimeline({ ...record, sessionBreakAboveMinutes: Infinity }, steps());
    if (!timeline.ok) throw new Error(timeline.reason);
    expect(read(playerOf(record, openTimeline(structuredClone(packTimeline(timeline)))!)).texts).toEqual(read(player).texts);
  });
});
