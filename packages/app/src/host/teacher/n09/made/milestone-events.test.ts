import { expect, it } from "vitest";
import type { ReplayPlayerChange, ReplayPlayerEntry } from "@/client/replay-record/replay-player";
import { EVIDENCE_SOURCES_V4, type EvidenceSourceV4 } from "@/domain/forensics/evidence-segment-v2";
import { byKind, MAJOR_EDIT_CHARACTERS, milestones } from "./milestone-events";

const step = (index: number, suggested = false): ReplayPlayerEntry => ({
  entry: "change", change: {
    index, kind: "insert", source: "editor", blockIds: ["a"], segment: index - 1, evidenceKind: "observed",
    ...(suggested && { suggestion: { beforeRevision: 1, authorRole: "teacher" as const } }),
  },
});
const text = new Map([[1, { inserted: " " }], [2, { inserted: "Početak." }]]);
const first = { kind: "submission" as const, attempt: 1, submissionId: "a", revision: 1 };

it("orders confirmed events by step and never infers finality or a revision from a comment", () => {
  expect(milestones([step(1), step(2), step(3, true), step(4, true)], text,
    new Map([[4, 2], [2, 1]]), [first, { ...first, attempt: 2, submissionId: "b", revision: 3 }], true))
    .toEqual([{ kind: "text", index: 2, evidence: "observed" }, { kind: "first", index: 2 }, { kind: "suggestion", index: 3, evidence: "observed" }, { kind: "submission", index: 4 }]);
});

it("does not claim a first text after a gap or with a pre-existing text", () => {
  expect(milestones([{ entry: "gap", gap: "starts_later", beforeIndex: 2 }, step(2)], text, new Map(), [], true)).toEqual([]);
  expect(milestones([step(2)], text, new Map(), [], false)).toEqual([]);
});

it("distinguishes a pinned revision from a first attempt and leaves withdrawn submissions out", () => {
  expect(milestones([step(1)], text, new Map([[1, 1]]), [], true)).toEqual([{ kind: "submission", index: 1 }]);
  expect(milestones([step(1)], text, new Map(), [first, { ...first, kind: "withdrawal" }], true)).toEqual([]);
});

it("keeps the first text's own evidence apart from the adjacent step and a simultaneous submission", () => {
  const change = { index: 2, kind: "insert", blockIds: ["a"], segment: 0 } as const;
  const unknown: ReplayPlayerEntry = { entry: "change", change: { ...change, source: "unattributed" } };
  expect(milestones([step(1), unknown], text, new Map([[2, 1]]), [first], true)).toEqual([
    { kind: "text", index: 2, evidence: undefined }, { kind: "first", index: 2 },
  ]);

  // V4 import is still outside the older ReplayPlayerChange source union.
  const imported: ReplayPlayerEntry = { entry: "change", change: {
    ...change, source: "import" as ReplayPlayerChange["source"], evidenceKind: "imported",
  } };
  const upload = { kind: "import", index: 2, evidence: "imported" };
  expect(milestones([step(1), imported], text, new Map([[2, 1]]), [], true)).toEqual([
    { kind: "text", index: 2, evidence: "imported" }, upload, { kind: "submission", index: 2 },
  ]);
  expect(milestones([{ entry: "gap", gap: "resumed", beforeIndex: 2 }, imported], text, new Map(), [], true)).toEqual([upload]);
  const reportedImport: ReplayPlayerEntry = { entry: "change", change: { ...imported.change, segment: 1, stepsNotReceived: true } };
  expect(milestones([step(1), reportedImport, step(3, true)], text, new Map([[2, 1]]), [first], true)).toEqual([
    upload, { kind: "first", index: 2 }, { kind: "suggestion", index: 3, evidence: "observed" },
  ]);
});

const reported: ReplayPlayerEntry = { entry: "change", change: {
  index: 2, kind: "insert", source: "editor", blockIds: ["a"], segment: 1,
  evidenceKind: "observed", stepsNotReceived: true,
} };

it("does not claim a first text on a reported change", () => {
  expect(milestones([step(1), reported], text, new Map(), [], true)).toEqual([]);
});

it("keeps the first text only if it was already known before a reported break", () => {
  const later = new Map([[2, { inserted: " " }], [3, { inserted: "Nastavak." }]]);
  expect(milestones([step(1), reported, step(3)], later, new Map(), [], true)).toEqual([]);
  const earlier = new Map([[1, { inserted: "Početak." }]]);
  expect(milestones([step(1), reported], earlier, new Map(), [], true))
    .toEqual([{ kind: "text", index: 1, evidence: "observed" }]);
});

const edits = (ids: string) => [...ids].map((id, i): ReplayPlayerChange => ({
  index: i + 1, sequence: i + 1, segment: 0, blockIds: [id], source: "editor", kind: "insert", evidenceKind: "observed",
}));
const entriesOf = (changes: ReplayPlayerChange[]): ReplayPlayerEntry[] => changes.map(change => ({ entry: "change", change }));
const words = new Map(Array.from({ length: 10 }, (_, i) => [i + 1, { inserted: "Tekst" }] as const));

it("names one return at the new edit of A, before a submission at the same position", () => {
  const calls: unknown[] = [];
  const events = milestones(entriesOf(edits("aabbaba")), words, new Map([[5, 1]]), [first], true,
    (at, a, b) => { calls.push([at, a, b]); return true; });
  expect(events).toEqual([
    { kind: "text", index: 1, evidence: "observed" }, { kind: "return", index: 5 },
    { kind: "first", index: 5 },
  ]);
  expect(calls).toEqual([[5, "a", "b"]]);
});

it("does not bridge a break, a group of steps, a structural edit, or an ambiguous block", () => {
  const returned = (entries: ReplayPlayerEntry[]) =>
    milestones(entries, words, new Map(), [], true, () => true).some(e => e.kind === "return");
  const pair = entriesOf(edits("aba"));
  expect(returned([...pair.slice(0, 2), { entry: "gap", gap: "resumed", beforeIndex: 3 }, pair[2]!])).toBe(false);
  for (const patch of [
    { stepsNotReceived: true }, { kind: "structure" }, { source: "paste" }, { source: "unattributed" },
    { blockIds: ["a", "b"] }, { sequence: 1 }, { sequence: 3 }, { suggestion: { beforeRevision: 1, authorRole: "teacher" } },
  ] satisfies Partial<ReplayPlayerChange>[]) {
    const changes = edits("aba");
    Object.assign(changes[1]!, patch);
    expect(returned(entriesOf(changes))).toBe(false);
  }
  expect(returned(entriesOf(edits("aaaaa")))).toBe(false);
  expect(returned(entriesOf(edits("abb")))).toBe(false);
  expect(returned(entriesOf(edits("aba")))).toBe(true);
});

it("starts a fresh run after reported steps and keeps the bound of five existing moments", () => {
  const changes = edits("abacaba");
  changes[2]!.stepsNotReceived = true;
  expect(milestones(entriesOf(changes), words, new Map(), [], true, () => true)
    .find(e => e.kind === "return")?.index).toBe(7);
  const five = edits("ababa");
  five[3]!.source = "import" as ReplayPlayerChange["source"];
  five[4]!.suggestion = { beforeRevision: 1, authorRole: "teacher" };
  expect(milestones(entriesOf(five), words, new Map([[4, 1], [5, 2]]), [first], true, () => true)
    .map(e => e.kind)).toEqual(["text", "import", "first", "suggestion", "submission"]);
});

it("does not turn a footnote, a merged edit, a missing event number or a reported return into a visit", () => {
  const special = new Map<number, { inserted: string; footnotes?: unknown }>(words);
  special.set(2, { inserted: "Tekst", footnotes: { inserted: "Bilješka" } });
  expect(milestones(entriesOf(edits("aba")), special, new Map(), [], false, () => true)).toEqual([]);
  const partial = edits("aba");
  delete partial[1]!.sequence;
  expect(milestones(entriesOf(partial), words, new Map(), [], false, () => true)).toEqual([]);
  const reported = edits("aba");
  reported[2]!.stepsNotReceived = true;
  expect(milestones(entriesOf(reported), words, new Map(), [], false, () => true)).toEqual([]);
  const joined = edits("aba");
  joined[2]!.blockIds = ["a", "b"];
  expect(milestones(entriesOf(joined), words, new Map(), [], false, () => true)).toEqual([]);
});

// D-343: how the input was made never changes a return. Other operations break the run.
const ordinary: Record<EvidenceSourceV4, boolean> = {
  editor: true, composition: true, "keyless-input": true,
  paste: false, cut: false, drop: false, "system-replacement": false, unattributed: false,
  "citation-form": false, import: false, "ai-transfer": false,
};

it.each(EVIDENCE_SOURCES_V4)("checks the boundary of ordinary text edits for %s", source => {
  for (const positions of [[0], [1], [2], [0, 1, 2]]) {
    const changes = edits("aba");
    for (const position of positions) changes[position]!.source = source as ReplayPlayerChange["source"];
    const returns = milestones(entriesOf(changes), words, new Map(), [], true, () => true)
      .filter(event => event.kind === "return");
    expect(returns).toEqual(ordinary[source] ? [{ kind: "return", index: 3 }] : []);
  }
});

it("ends the run on a source outside the signed vocabulary", () => {
  const changes = edits("aba");
  changes[1]!.source = "unknown" as ReplayPlayerChange["source"];
  expect(milestones(entriesOf(changes), words, new Map(), [], false, () => true)).toEqual([]);
});

const citation = (index: number, afterCount = 1) => ({ index, source: "s", citation: { beforeCount: 0, afterCount } });

it("marks the first added citation and claims none without one or after a gap", () => {
  const run = (entries: ReplayPlayerEntry[], sources: ReturnType<typeof citation>[], emptyStart = true) =>
    milestones(entries, new Map(), new Map(), [], emptyStart, undefined, sources);
  expect(run([step(1), step(2), step(3)], [citation(3), citation(2)])).toEqual([{ kind: "citation", index: 2, evidence: "observed" }]);
  expect(run([step(1)], [])).toEqual([]);
  expect(run([step(1)], [citation(1, 0)])).toEqual([]);
  expect(run([{ entry: "gap", gap: "starts_later", beforeIndex: 2 }, step(2)], [citation(2)])).toEqual([]);
  expect(run([step(2)], [citation(2)], false)).toEqual([]);
});

it("keeps five moments at most and gives up the first text", () => {
  const imported: ReplayPlayerEntry = { entry: "change", change: {
    index: 2, kind: "insert", blockIds: ["a"], segment: 1, source: "import" as ReplayPlayerChange["source"], evidenceKind: "imported",
  } };
  const kinds = milestones([step(1), imported, step(3, true), step(4)], new Map([[1, { inserted: "Početak." }]]),
    new Map([[3, 1], [4, 2]]), [first], true, undefined, [citation(4)]).map((e) => e.kind);
  expect(kinds).toEqual(["import", "suggestion", "first", "citation", "submission"]);
});

const sized = (characters: number) => "a".repeat(characters);

it("names the single largest edit at the threshold or above it, once", () => {
  const edit = (texts: Map<number, { inserted: string; removed?: string }>) =>
    milestones([step(1), step(2), step(3)], texts, new Map(), [], false).filter((e) => e.kind === "edit");
  expect(MAJOR_EDIT_CHARACTERS).toBe(200);
  expect(edit(new Map([[2, { inserted: sized(199) }]]))).toEqual([]);
  expect(edit(new Map([[2, { inserted: sized(200) }]]))).toEqual([{ kind: "edit", index: 2, evidence: "observed" }]);
  // Removing counts like putting in; of equal sizes the earlier stays.
  expect(edit(new Map([[1, { inserted: sized(250) }], [2, { inserted: "", removed: sized(300) }], [3, { inserted: sized(300) }]]))[0]?.index).toBe(2);
  // Text moved from one place to another is not a larger edit.
  expect(edit(new Map([[2, { inserted: sized(300), removed: sized(300) }]]))).toEqual([]);
});

it("shows the weaker evidence when the largest edit mixes both", () => {
  const entry = step(1);
  if (entry.entry === "change") Object.assign(entry.change, { mixedEvidence: ["observed", "reported"] });
  expect(milestones([entry], new Map([[1, { inserted: sized(300) }]]), new Map(), [], false).find((e) => e.kind === "edit"))
    .toEqual({ kind: "edit", index: 1, evidence: ["observed", "reported"] });
});

it("leaves imports, restored versions, automatic replacements and reported steps out of the larger edit", () => {
  for (const patch of [
    { source: "import" }, { source: "system-replacement" }, { restore: {} }, { studio: "x" }, { stepsNotReceived: true },
  ] as unknown as Partial<ReplayPlayerChange>[]) {
    const entry = step(1);
    if (entry.entry === "change") Object.assign(entry.change, patch);
    expect(milestones([entry], new Map([[1, { inserted: sized(300) }]]), new Map(), [], false).some((e) => e.kind === "edit")).toBe(false);
  }
});

it("orders a submission, a larger edit and a citation by kind and keeps five at most", () => {
  const texts = new Map([[1, { inserted: "Početak." }], [2, { inserted: sized(300) }]]);
  const events = milestones([step(1), step(2), step(3), step(4, true)], texts, new Map([[4, 1]]), [first], true, undefined, [citation(3)]);
  expect(byKind(events).map((e) => e.kind)).toEqual(["first", "edit", "citation", "suggestion", "text"]);
  expect(events.map((e) => e.index)).toEqual([1, 2, 3, 4, 4]);
  expect(byKind(milestones([step(1), step(2)], new Map(), new Map(), [], false))).toEqual([]);
});
