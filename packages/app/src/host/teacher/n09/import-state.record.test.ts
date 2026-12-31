import type { EditorState } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { buildRecordV4, V4_START_JCS } from "@/client/replay-record/replay-record-v4.fixture";
import { createBrowserReplayStepsV4 } from "@/client/replay-record/replay-steps";

import { importState } from "./import-state";

const id = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const next = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

/** An ordinary import as the recorder signs it: `unattributed`, with the import mark on the text. */
const arrive = (state: EditorState) => state.tr.insert(state.doc.content.size,
  state.schema.node("paragraph", { nodeId: id }, [state.schema.text("Uvezeni tekst.", [state.schema.mark("imported")])]));

/** Where the imported paragraph ends, inside it. */
function end(state: EditorState) {
  let at = -1;
  state.doc.forEach((node, offset) => { if (node.attrs.nodeId === id) at = offset + node.nodeSize - 1; });
  return at;
}

async function labelAfter(...edits: ((state: EditorState) => EditorState["tr"])[]) {
  const built = await buildRecordV4([[{ source: "unattributed", edit: arrive },
    ...edits.map(edit => ({ source: "unattributed" as const, edit }))]]);
  const player = await buildReplayPlayer({ startDocument: V4_START_JCS, segments: built.segments,
    head: built.head, resumeDocuments: {} }, createBrowserReplayStepsV4());
  if (!player.ok) throw Error(player.reason);
  return importState(player.paragraphHistory(id), true, player.total);
}

describe("TEH-51 on a signed record: an ordinary import", () => {
  it("says imported when nothing was changed afterwards", async () => {
    expect(await labelAfter()).toBe("imported");
  });

  it("says edited after words were added, or a part was set in bold", async () => {
    expect(await labelAfter(state => state.tr.insertText(" Dopuna.", end(state)))).toBe("edited");
    expect(await labelAfter(state => state.tr.addMark(end(state) - 6, end(state), state.schema.mark("bold")))).toBe("edited");
  });

  it("stays imported after Enter at its end and writing below it", async () => {
    expect(await labelAfter(state => state.tr.split(end(state), 1, [{ type: state.schema.nodes.paragraph!, attrs: { nodeId: next } }]),
      state => state.tr.insertText("Novi red.", state.doc.content.size - 1))).toBe("imported");
  });
});
