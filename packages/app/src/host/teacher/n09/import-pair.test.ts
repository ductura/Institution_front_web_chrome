import { expect, it, vi } from "vitest";

import { replayStepsFor } from "@/client/replay";
import { buildReplayPlayer, type ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { buildRecordV4, V4_START_JCS, v4Schema as schema, type V4RecordedEdit } from "@/client/replay-record/replay-record-v4.fixture";
import { importDisplay } from "./import-pair";
import { changeTexts } from "./panel-model";
import { historiesOf } from "./video";
import { storyOf } from "./story-rows";

const text = "Crvene jabuke dozrijevaju u rujnu.";
const more = " Ubrali smo ih dvadeset.";
const id = "55555555-2222-4333-8111-000000000033";

async function record(...events: V4RecordedEdit[]) {
  const { segments, head } = await buildRecordV4([events]);
  const input = { startDocument: V4_START_JCS, segments, head, resumeDocuments: {} };
  const result = await buildReplayPlayer(input, replayStepsFor(input)!);
  if (!result.ok) throw Error(result.reason);
  return result;
}

const replacement = (marked: boolean) => record(
  state => state.tr.insertText("U vrtu je stablo.", 1),
  { source: "unattributed", edit: state => state.tr.insert(state.doc.content.size,
    schema.node("paragraph", { nodeId: id }, schema.text(text, marked ? [schema.mark("imported")] : []))) },
  state => state.tr.insert(state.doc.content.size - 1, schema.text(more)),
);

it("shows a marked paragraph at its first appearance, with a separate identifier step and later edit", async () => {
  const player = await replacement(true);
  expect(storyOf(player, [])[0]!.rows).toMatchObject([
    { first: 1, kind: "type" },
    { first: 2, kind: "add", annotation: "Tekst s oznakom uvoza", place: { ordinal: 2 }, inserted: text, evidence: null },
    { first: 3, annotation: "Odlomak dobiva identifikator", place: { ordinal: 2 }, inserted: "", evidence: null },
    { first: 4, annotation: null, inserted: more.trim() },
  ]);
});

it("does not infer an import from the source or a mark added to earlier text", async () => {
  const markedLater = await record(state => state.tr.insertText(text, 1),
    { source: "unattributed", edit: state => state.tr.addMark(1, text.length + 1, schema.mark("imported")) });
  for (const player of [markedLater, await replacement(false)]) {
    expect(storyOf(player, [])[0]!.rows.every(row => row.row === "change" && !row.annotation)).toBe(true);
  }
});

it("leaves uncertain, interrupted and unrelated changes alone", async () => {
  const player = await replacement(true);
  const changes = player.entries.flatMap(e => e.entry === "change" ? [e.change] : []);
  const texts = changeTexts(historiesOf(changes, player.paragraphHistory));
  const read = vi.fn(player.documentAt);
  const source = { ...player, documentAt: read };
  const withoutPair = (update: Partial<ReplayPlayerChange>) =>
    importDisplay(source, changes.map(c => c.index === 3 ? { ...c, ...update } : c), texts);
  for (const change of [{ sequence: undefined }, { sequence: 3 }, { segment: 1 }, { stepsNotReceived: true as const }, { source: "paste" as const }]) {
    expect(withoutPair(change)).toBe(texts);
  }
  expect(importDisplay({ ...source, entries: [...player.entries, { entry: "gap", gap: "resumed", beforeIndex: 3 }] }, changes, texts)).toBe(texts);
  expect(read).not.toHaveBeenCalled();
  expect(withoutPair({ blockIds: ["different"] })).toBe(texts);
  expect(importDisplay({ ...player, documentBefore: () => player.documentAt(2) }, changes, texts)).toBe(texts);
  expect(importDisplay(player, changes, texts).get(2)?.inserted).toBe(text);
  expect(texts.get(2)?.inserted).toBe("");
  expect(texts.get(3)?.inserted).toBe(text);
});
