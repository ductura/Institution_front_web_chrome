import { hasLayer, layers, shownLayers } from "./replay-layers";
import { expect, it } from "vitest";
import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { replayContents } from "./replay-contents";

function step(index: number, patch: Partial<ReplayPlayerChange>) {
  const change: ReplayPlayerChange = { index, segment: 0, kind: "insert", source: "editor", blockIds: [], ...patch };
  return { entry: "change" as const, change };
}

it("counts each event once in the record and once per applicable layer across a restart", () => {
  const citation = { blockId: null, paragraphId: null, sourceId: "a", locator: null, via: null, rq: null, beforeCount: 0, afterCount: 2 };
  const result = replayContents({ entries: [
    step(1, { sequence: 1, citationChanges: [citation, { ...citation, sourceId: "b" }] }),
    step(2, { sequence: 1, citationChanges: [citation] }),
    step(3, { sequence: 1, kind: "structure", sourceChanges: { added: ["a", "b"], removed: [] } }),
    step(4, { sequence: 2, kind: "format" }),
    { entry: "gap", beforeIndex: 5, gap: "resumed" },
    step(5, { segment: 2, sequence: 1, stepsNotReceived: true, restore: { revision: 3, restoredFromRevision: 1 },
      resolution: { conflictBaseRevision: 2 }, suggestion: { beforeRevision: 2, authorRole: "teacher" } }),
  ] });
  expect(result).toEqual({ gaps: 1, reported: true, checked: { events: 3, counts: {
    content: 2, structure: 1, format: 1, sources: 1, citations: 1, explanations: 1,
  } } });
});

it("keeps a missing event number unknown and the device report separate from gaps", () => {
  expect(replayContents({ entries: [step(1, { sequence: 1 }), step(2, { stepsNotReceived: true })] }))
    .toEqual({ gaps: 0, reported: true, checked: null });
  expect(replayContents({ entries: [] }).checked?.events).toBe(0);
});

it("filters by shown change without losing the other layers of a step joined for display", () => {
  const index = shownLayers({ entries: [
    step(1, { sequence: 1 }), step(2, { sequence: 1, kind: "structure" }),
    { entry: "gap", beforeIndex: 3, gap: "resumed" },
    step(3, { sequence: 1, segment: 2, kind: "structure", sourceOrder: "start" }),
    step(4, { sequence: 2, segment: 2, kind: "structure", sourceOrder: "continuation" }),
    step(5, { sequence: 3, segment: 2, kind: "format", restore: { revision: 3, restoredFromRevision: 1 } }),
  ] }, i => Math.ceil(i / 2), 3);
  const known = (position: number) => layers.filter(name => hasLayer(index[position]!, name));
  expect(known(0)).toEqual([]);
  expect(known(1)).toEqual(["content", "structure"]);
  expect(known(2)).toEqual(["structure", "sources"]);
  expect(known(3)).toEqual(["format", "explanations"]);
});
