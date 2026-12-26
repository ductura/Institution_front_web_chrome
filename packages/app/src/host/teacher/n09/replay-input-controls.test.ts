import { describe, expect, it } from "vitest";

import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { buildRecordV4, type V4RecordedEdit, V4_START_JCS } from "@/client/replay-record/replay-record-v4.fixture";
import { createBrowserReplayStepsV4 } from "@/client/replay-record/replay-steps";

import { lookKinds } from "./kinds";
import { changeTexts } from "./panel-model";
import { shownRecord } from "./shown-record";
import { bigPastes, historiesOf, marksOf, railMarksOf } from "./video";

// R-141, R-167: the record has no screen-reader, language or template flag. These
// tests exercise the recorded changes, not a particular device or its capture.
const inputs = [
  ["Croatian", "Voda se zadržava u vrtu."],
  ["Japanese", "庭に水がたまります。"],
  ["a repeated blank form", "Mjesto: ____ Datum: ____ Opažanje: ____ ".repeat(8)],
] as const;

describe("replay marks for identical insertions", () => {
  it.each(inputs)("marks only the recorded paste of %s text", async (_, text) => {
    // All four changes append the very same text in the same paragraph.
    const sources = ["keyless-input", "unattributed", "composition", "paste"] as const;
    const edits = sources.map((source): V4RecordedEdit => ({
      source, edit: state => state.tr.insertText(text, state.doc.content.size - 1),
    }));
    const { segments, head } = await buildRecordV4([edits]);
    const record = await buildReplayPlayer(
      { startDocument: V4_START_JCS, segments, head, resumeDocuments: {} }, createBrowserReplayStepsV4(),
    );
    if (!record.ok) throw new Error(record.reason);
    const { player } = shownRecord(record, []);
    const changes = player.entries.flatMap(e => e.entry === "change" ? [e.change] : []);
    expect(changes.map(c => c.source)).toEqual(sources);
    const histories = historiesOf(changes, player.paragraphHistory);
    const texts = changeTexts(histories);
    expect(changes.map(c => texts.get(c.index))).toEqual(sources.map(() => ({ inserted: text, removed: "" })));
    expect([...lookKinds(changes, texts).values()]).toEqual(["add", "add", "add", "paste"]);

    const marks = marksOf(histories);
    const paste = { index: 4, kind: "paste", source: "paste", chars: Array.from(text).length };
    expect(marks).toMatchObject([paste]);
    expect(railMarksOf(histories, changes)).toEqual([paste]);
    expect([...bigPastes(marks, 0)]).toEqual([4]);
  });
});
