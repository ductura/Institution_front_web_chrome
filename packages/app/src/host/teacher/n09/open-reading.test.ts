import { expect, it } from "vitest";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV4 } from "@/client/replay-record/replay-steps";
import { buildRecordV4, typeAtV4, V4_START_JCS, v4Schema, V4_SECOND_NODE_ID } from "@/client/replay-record/replay-record-v4.fixture";
import { openFactOf } from "../../shared/open-reading/OpenReading";

// A pasted paragraph break can move the suffix into the history of the new paragraph.
it.each([["", null], ["novi", "paste"]] as const)("checks the text of a two-paragraph paste (%s)", async (text, fact) => {
  const { segments, head } = await buildRecordV4([[
    typeAtV4(1, "Prvi kraj"),
    { source: "paste", edit: state => {
      const first = state.doc.firstChild!;
      const paragraph = (nodeId: string, value: string) => first.type.create({ ...first.attrs, nodeId },
        value ? v4Schema.text(value) : null);
      const doc = state.doc.type.create(state.doc.attrs, [
        paragraph(first.attrs.nodeId, text), paragraph(V4_SECOND_NODE_ID, text ? "drugi " : ""),
      ]);
      return state.tr.replace(6, 6, doc.slice(1, doc.content.size - 1));
    } },
  ]]);
  const record = await buildReplayPlayer({ startDocument: V4_START_JCS, segments, head, resumeDocuments: {} }, createBrowserReplayStepsV4());
  if (!record.ok) throw new Error(record.reason);
  const changes = record.entries.flatMap(e => e.entry === "change" && e.change.source === "paste" ? [e.change] : []);
  const edits = changes.map(change => change.blockIds.flatMap(id => record.paragraphHistory(id).flatMap(e =>
    e.entry === "change" && e.index === change.index ? [e] : [])));
  expect(edits.flat().map(e => e.removed).join("")).toBe("kraj");
  expect(edits.flat().map(e => e.inserted).join("")).toBe(text ? "novidrugi kraj" : "kraj");
  expect(changes.map((change, i) => openFactOf(change, edits[i]!))).toEqual([fact, null]);
});
