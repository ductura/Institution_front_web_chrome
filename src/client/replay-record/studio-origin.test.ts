import { describe, expect, it } from "vitest";
import { buildRecordV4, V4_START_JCS } from "./replay-record-v4.fixture";
import { createBrowserReplayStepsV4 } from "./replay-steps";
import { buildReplayPlayer } from "./replay-player";
import { isStudioInsertion, studioBlockLabel } from "./studio-origin";

const id = "blk_" + "a".repeat(32);
const date = "2026-01-03T08:12:34.000Z";
const text = "Iz Studija · " + date + " · " + id;
const first = { type: "paragraph", content: [{ type: "text", text, marks: [{ type: "imported" }] }] };
const step = { from: 2, to: 2, stepType: "replace", slice: { content: [first, { type: "paragraph" }] } };

describe("Studio origin in the signed record", () => {
  it("only recognises an imported block insertion, never a pasted or typed label", () => {
    expect(studioBlockLabel(first)).toEqual({ blockId: id, exportedAt: date });
    expect(isStudioInsertion("unattributed", step)).toBe(true);
    for (const source of ["paste", "drop", "editor", "keyless-input"]) expect(isStudioInsertion(source, step)).toBe(false);
    for (const invalid of [{ ...step, to: 5 }, { ...step, slice: { ...step.slice, openStart: 1 } },
      { ...step, slice: { content: [first] } }]) expect(isStudioInsertion("unattributed", invalid)).toBe(false);
    for (const run of [{ ...first.content[0], marks: [] }, { ...first.content[0], text: text + "!" },
      { ...first.content[0], text: text.replace("01-03", "02-31") }]) {
      expect(studioBlockLabel({ ...first, content: [run] })).toBeNull();
    }
  });

  it("survives the recorder and player as one displayed step with no synthetic keystrokes or added private metadata", async () => {
    const built = await buildRecordV4([[{ source: "unattributed", edit(state) {
      const { schema } = state;
      const paragraph = (nodeId: string, input: string) => schema.node("paragraph", { nodeId },
        [schema.text(input, [schema.mark("imported")])]);
      return state.tr.insert(state.doc.content.size, [paragraph("cccccccc-cccc-4ccc-8ccc-cccccccccccc", text),
        paragraph("dddddddd-dddd-4ddd-8ddd-dddddddddddd", "Tekst iz bilježnice")]);
    } }]]);
    const player = await buildReplayPlayer({ startDocument: V4_START_JCS, segments: built.segments,
      head: built.head, resumeDocuments: {} }, createBrowserReplayStepsV4());
    if (!player.ok) throw Error(player.reason);
    expect(player.total).toBe(3); // one insertion, two nodeId assignments
    expect(player.entries[0]).toMatchObject({ entry: "change", change: { studio: "insert", source: "unattributed" } });
    expect(JSON.stringify(player.entries)).not.toContain(id);
    expect(JSON.stringify(player.entries)).not.toContain(date);
    expect(player.paragraphHistory("dddddddd-dddd-4ddd-8ddd-dddddddddddd")[0]).toMatchObject({ studio: "continuation" });
  });
});
