import { expect, it } from "vitest";

import { loadGoldenVectors } from "../../../packages/editor-core/src/document/forensics/golden-vectors/load";
import { canonicalizeJcs } from "@/domain/forensics/jcs";
import { replayStepsFor } from "./replay-format";
import { buildReplayPlayer } from "./replay-player";

// R-174: the independently authored chain shipped in 5caefa67. Use the archived
// bytes, including both steps of the paste, without running a recorder.
it("replays the archived v1 chain through every step with the original sources", async () => {
  const { chain } = loadGoldenVectors();
  const record = {
    startDocument: canonicalizeJcs(chain.documentStates[0]!.value),
    segments: chain.segments.map(s => Buffer.from(s.canonicalUtf8Hex, "hex").toString("utf8")),
    head: chain.head,
    resumeDocuments: {},
  };
  const steps = replayStepsFor(record);
  if (!steps) throw new Error("v1 replay unavailable");
  expect(steps.transactionFormat).toBe("ductus-edit-steps-v1");
  const player = await buildReplayPlayer(record, steps);
  if (!player.ok) throw new Error(player.reason);
  expect(player.end).toBe("complete");
  expect(player.total).toBe(6);

  // The vector stores two plain paragraphs after each event. Inside the paste,
  // the suffix is already present one step before the prefix is inserted.
  const frames = chain.documentStates.map(({ value }) => {
    const { nodes } = value as { nodes: { id: string; children: { text: string }[] }[] };
    return nodes.map(node => ({ id: node.id, text: node.children.map(child => child.text).join("") }));
  });
  const [first, second] = frames[0]!;
  const sources = ["editor", "paste", "paste", "composition", "keyless-input", "unattributed"];
  const sequences = [1, 2, 2, 3, 4, 5]; // Both paste steps belong to event 2.
  const changes = sources.map((source, i) => ({
    entry: "change",
    change: {
      index: i + 1, sequence: sequences[i], kind: "insert", source, segment: i < 3 ? 0 : 1,
      blockIds: [i < 3 ? first!.id : second!.id],
      ...(source !== "unattributed" && { evidenceKind: "observed" }),
    },
  }));
  // Two empty paragraphs are not the single paragraph of canonical revision zero.
  expect(player.entries).toEqual([{ entry: "gap", gap: "starts_later", beforeIndex: 1 }, ...changes]);

  const pasted = frames[2]!;
  expect(pasted[0]!.text).toMatch(/^Đ: /);
  frames.splice(2, 0, [{ ...pasted[0]!, text: pasted[0]!.text.slice("Đ: ".length) }, pasted[1]!]);
  expect(frames).toHaveLength(player.total + 1);
  for (const [index, paragraphs] of frames.entries()) {
    expect(player.documentAt(index), "archived change " + index).toEqual({
      type: "doc",
      content: paragraphs.map(({ id, text }) => ({
        type: "paragraph", attrs: { nodeId: id },
        ...(text && { content: [{ type: "text", text }] }),
      })),
    });
  }
});
