// Records of invented filler text, written by the editor's own recorder (no real work or person).
import { buildRecordV4, V4_DOCUMENT_ID, v4Schema, type V4RecordedEdit } from "@/client/replay-record/replay-record-v4.fixture";
import { describe, expect, it } from "vitest";

import { eventLogMessages as t } from "./messages.hr";
import { checkEventLog, rowsOf } from "./model";

describe("an empty line has no source to speak of", () => {
  const V4 = V4_DOCUMENT_ID;
  const node = (type: string, id: number, extra: Record<string, unknown> = {}) =>
    v4Schema.nodeFromJSON({ type, attrs: { nodeId: `dddddddd-0000-4000-8000-00000000000${id}`, ...extra } });
  const TABLE = { rows: [["A"]], header: false, stripes: false, landscape: false };
  /** Two tables (events 1 and 2) and, as the editor opens it on a click between them, an empty paragraph; then what `after` does in it. */
  const record = (...after: V4RecordedEdit[]) => buildRecordV4([[
    (state) => state.tr.insert(state.doc.content.size, node("table", 1, TABLE)),
    (state) => state.tr.insert(state.doc.content.size, node("table", 2, TABLE)),
    { source: "unattributed", edit: (state) => state.tr.insert(state.doc.content.size - 1, node("paragraph", 3)) },
    ...after,
  ]]);
  const inIt = (text: string) => (state: Parameters<Extract<V4RecordedEdit, (...a: never[]) => unknown>>[0]) => state.tr.insertText(text, state.doc.content.size - 2);
  const rows = async (...after: V4RecordedEdit[]) => {
    const { segments, head } = await record(...after);
    const log = await checkEventLog(V4, { kind: "ready", segments, head, receipt: { kind: "none" } });
    expect(log.chain).toEqual({ kind: "intact" });
    return log.rows.slice(2).map((row) => [row.sequence, row.kind]);
  };

  it("says a new empty line, in its own place and number", async () => {
    expect(await rows()).toEqual([[3, "novi prazan redak"]]);
  });

  it("keeps it so when the line is typed in later", async () => {
    expect(await rows(inIt("Ogledno"))).toEqual([[3, t.blankLine], [4, t.sources.editor]]);
  });

  it("still shows text whose source was not observed", async () => {
    expect(await rows({ source: "unattributed", edit: inIt("Ogledno") })).toEqual([[3, t.blankLine], [4, t.sources.unattributed]]);
  });

  it("leaves a paste as a paste, also one without a letter", () => {
    const steps = [{ stepType: "replace", from: 0, to: 0, slice: { content: [{ type: "paragraph", attrs: { nodeId: null } }] } }];
    expect(rowsOf([{ events: [{ sequence: 1, source: "paste", steps }, { sequence: 2, source: "unattributed", steps }] }]).map((row) => row.kind))
      .toEqual([t.sources.paste, t.blankLine]);
  });
});
