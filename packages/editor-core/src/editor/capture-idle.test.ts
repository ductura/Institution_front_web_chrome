// @vitest-environment node
import { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { fc, test } from "@fast-check/vitest";
import { afterAll, describe, expect, it, vi } from "vitest";

import { revisionZeroDocumentV4 } from "../document/document/revision-zero";
import { changeOf, type BuiltSegment, type CapturedChange, EvidenceRecorder, type SegmentContext } from "./capture";
import * as rewrite from "./capture-rewrite";
import { computeInThread, replayerFor, type EvidenceCompute } from "./evidence-compute";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV4 } from "./interop-v4";
import type { IdleDeadlineLike, IdleScheduler } from "./main-thread-pause";
import { createEditorExtensions, createEditorExtensionsV4 } from "./schema";

vi.mock("./capture-rewrite", async (original) => {
  const real = await original<typeof import("./capture-rewrite")>();
  return { ...real, writtenSteps: vi.fn(real.writtenSteps) };
});

/**
 * PERF-11B (editor-evidencija-u-idle): the steps of recorded changes are made in idle callbacks and the
 * digests once per recorder. Every byte of a segment must stay what the build alone makes. Synthetic text only.
 */

const ID_A = "aaaaaaaa-0000-4000-8000-00000000000a";
const T0 = Date.parse("2026-12-19T09:00:00.000Z");
const CONTEXT: SegmentContext = {
  documentId: "dokument-izmisljeni",
  sessionId: "11111111-1111-4111-8111-111111111111",
  segmentId: "22222222-2222-4222-8222-222222222222",
  evidenceProfileId: "profil-izmisljeni",
  sequenceFrom: 1,
  predecessorSegmentHash: null,
};

/** Idle periods that come only when the test says, each with the time it says is left. */
function manualIdle() {
  const asked: ((deadline: IdleDeadlineLike) => void)[] = [];
  const scheduler: IdleScheduler = (work) => void asked.push(work);
  return {
    scheduler,
    get asked() {
      return asked.length;
    },
    /** One idle period for every callback asked so far; those asked during it wait for the next. */
    run(remainingMs = 50, didTimeout = false) {
      for (const work of asked.splice(0)) work({ didTimeout, timeRemaining: () => remainingMs });
    },
    /** Idle periods until nothing is asked any more. */
    async drain(remainingMs = 50) {
      for (let i = 0; i < 10_000 && asked.length > 0; i++) {
        this.run(remainingMs);
        await Promise.resolve();
      }
    },
  };
}

type Version = 1 | 4;

function editorOf(version: Version, text: string) {
  const editor = version === 4
    ? new Editor({ element: null, extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV4(revisionZeroDocumentV4()) })
    : new Editor({
      element: null, extensions: createEditorExtensions(),
      content: { type: "doc", content: [{ type: "paragraph", attrs: { nodeId: ID_A }, content: [{ type: "text", text }] }] },
    });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  return editor;
}

/** Every change of one editor goes to each recorder, the same object to all. */
function feed(editor: Editor, recorders: readonly EvidenceRecorder[], clock: { at: number }) {
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const all: Transaction[] = [transaction, ...appendedTransactions];
    if (!all.some((tr) => tr.docChanged)) return;
    const change: CapturedChange = changeOf(all, "editor", clock.at);
    for (const recorder of recorders) recorder.record(change);
  });
}

type Outcome = { kind: "segments"; segments: BuiltSegment[] } | { kind: "failed"; code: unknown; segments: BuiltSegment[] };

/** Every segment the recorder gives now, chained, or the failure it ends in. */
async function drainAll(recorder: EvidenceRecorder, context: { sequenceFrom: number; predecessorSegmentHash: string | null }): Promise<Outcome> {
  recorder.close();
  const segments: BuiltSegment[] = [];
  for (;;) {
    let built: BuiltSegment | null;
    try {
      built = await recorder.takeSegment({ ...CONTEXT, ...context });
    } catch (error) {
      return { kind: "failed", code: (error as { code?: unknown }).code, segments };
    }
    if (built === null) return { kind: "segments", segments };
    segments.push(built);
    context.sequenceFrom += built.eventCount;
    context.predecessorSegmentHash = built.sha256;
  }
}

/** What of a segment must be the same: its bytes, hash, document and timing. */
const bytesOf = (outcome: Outcome) => ({
  ...outcome,
  segments: outcome.segments.map((built) => ({
    bytes: new TextDecoder().decode(built.bytes), sha256: built.sha256, document: new TextDecoder().decode(built.document),
    timing: built.timing, eventCount: built.eventCount,
  })),
});

type Op =
  | { kind: "type"; text: string; waitMs: number }
  | { kind: "delete"; count: number }
  | { kind: "enter" }
  | { kind: "bold" }
  | { kind: "idle"; remainingMs: number; didTimeout: boolean }
  | { kind: "drain" };

const op: fc.Arbitrary<Op> = fc.oneof(
  { weight: 5, arbitrary: fc.record({ kind: fc.constant("type" as const), text: fc.stringMatching(/^[a-zčćšđž \u{1F600}]{1,4}$/u), waitMs: fc.constantFrom(20, 150, 450, 31_000) }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant("delete" as const), count: fc.integer({ min: 1, max: 3 }) }) },
  { weight: 1, arbitrary: fc.constant({ kind: "enter" as const }) },
  { weight: 1, arbitrary: fc.constant({ kind: "bold" as const }) },
  { weight: 3, arbitrary: fc.record({ kind: fc.constant("idle" as const), remainingMs: fc.constantFrom(0, 3, 10, 50), didTimeout: fc.boolean() }) },
  { weight: 2, arbitrary: fc.constant({ kind: "drain" as const }) },
);

/** What the random runs covered, so a run that builds nothing cannot pass for one that compares bytes. */
const covered = { segments: 0, failures: 0 };

/** The same edits recorded with idle work and without it; both give the same outcome at every drain. */
async function compare(version: Version, ops: readonly Op[]) {
  const idle = manualIdle();
  const compute = (): EvidenceCompute => computeInThread(replayerFor(version === 4 ? 4 : undefined));
  const early = new EvidenceRecorder(undefined, version, undefined, compute(), idle.scheduler);
  const late = new EvidenceRecorder(undefined, version, undefined, compute(), null);
  const editor = editorOf(version, "Odlomak izmišljen");
  const clock = { at: T0 };
  feed(editor, [early, late], clock);
  const chains = { early: { sequenceFrom: 1, predecessorSegmentHash: null as string | null }, late: { sequenceFrom: 1, predecessorSegmentHash: null as string | null } };
  const outcomes: [unknown, unknown][] = [];
  try {
    for (const step of ops) {
      if (!early.intact || !late.intact) break;
      const { state } = editor;
      const end = state.selection.from;
      if (step.kind === "type") {
        clock.at += step.waitMs;
        editor.view.dispatch(state.tr.insertText(step.text));
      } else if (step.kind === "delete") {
        const from = Math.max(1, end - step.count);
        if (from < end) editor.view.dispatch(state.tr.delete(from, end));
      } else if (step.kind === "enter") {
        editor.commands.splitBlock();
      } else if (step.kind === "bold") {
        const from = Math.max(1, end - 3);
        if (from < end) editor.view.dispatch(state.tr.addMark(from, end, state.schema.marks.bold!.create()));
      } else if (step.kind === "idle") {
        idle.run(step.remainingMs, step.didTimeout);
        await Promise.resolve();
      } else {
        outcomes.push([bytesOf(await drainAll(early, chains.early)), bytesOf(await drainAll(late, chains.late))]);
      }
    }
    outcomes.push([bytesOf(await drainAll(early, chains.early)), bytesOf(await drainAll(late, chains.late))]);
  } finally {
    editor.destroy();
  }
  for (const [withIdle, without] of outcomes) {
    expect(withIdle).toEqual(without);
    const outcome = without as Outcome;
    covered.segments += outcome.segments.length;
    if (outcome.kind === "failed") covered.failures += 1;
  }
}

describe("PERF-11B: evidence work in idle callbacks keeps every byte", () => {
  afterAll(() => {
    expect(covered.segments).toBeGreaterThan(40);
  });

  test.prop([fc.array(op, { minLength: 1, maxLength: 40 })], { numRuns: 40 })("v1: same segments with and without idle work", async (ops) => {
    await compare(1, ops);
  });

  test.prop([fc.array(op, { minLength: 1, maxLength: 40 })], { numRuns: 40 })("v4: same segments with and without idle work", async (ops) => {
    await compare(4, ops);
  });

  it("a failure made in an idle callback is thrown by the build, like the build's own (half a surrogate pair)", async () => {
    const idle = manualIdle();
    const early = new EvidenceRecorder(undefined, 1, undefined, undefined, idle.scheduler);
    const late = new EvidenceRecorder(undefined, 1, undefined, undefined, null);
    const editor = editorOf(1, "Odlomak \u{1F600} B");
    feed(editor, [early, late], { at: T0 });
    editor.commands.setTextSelection(editor.state.doc.content.size - 1);
    editor.view.dispatch(editor.state.tr.insertText("x"));
    editor.view.dispatch(editor.state.tr.delete(10, 11));
    await idle.drain();
    const withIdle = await drainAll(early, { sequenceFrom: 1, predecessorSegmentHash: null });
    const without = await drainAll(late, { sequenceFrom: 1, predecessorSegmentHash: null });
    editor.destroy();
    expect(withIdle.kind).toBe("failed");
    expect(bytesOf(withIdle)).toEqual(bytesOf(without));
    expect(early.intact).toBe(false);
  });
});

describe("PERF-11B: where the work runs", () => {
  it("the steps of every change are made in idle periods; the build does not make them again", async () => {
    const idle = manualIdle();
    const recorder = new EvidenceRecorder(undefined, 4, undefined, computeInThread(replayerFor(4)), idle.scheduler);
    const editor = editorOf(4, "");
    feed(editor, [recorder], { at: T0 });
    const written = vi.mocked(rewrite.writtenSteps);
    for (const char of "Ogledni tekst") editor.view.dispatch(editor.state.tr.insertText(char, editor.state.doc.content.size - 1));
    expect(idle.asked).toBe(1);
    written.mockClear();
    await idle.drain();
    const inIdle = written.mock.calls.length;
    expect(inIdle).toBeGreaterThanOrEqual("Ogledni tekst".length);
    recorder.close();
    const built = await recorder.takeSegment(CONTEXT);
    editor.destroy();
    expect(built?.eventCount).toBe(1);
    expect(written.mock.calls.length).toBe(inIdle);
  });

  it("an idle period with little time left starts one change and asks for another period", async () => {
    const idle = manualIdle();
    const recorder = new EvidenceRecorder(undefined, 4, undefined, computeInThread(replayerFor(4)), idle.scheduler);
    const editor = editorOf(4, "");
    feed(editor, [recorder], { at: T0 });
    for (const char of "abc") editor.view.dispatch(editor.state.tr.insertText(char, editor.state.doc.content.size - 1));
    const written = vi.mocked(rewrite.writtenSteps);
    written.mockClear();
    idle.run(0);
    expect(written.mock.calls.length).toBe(1);
    expect(idle.asked).toBe(1);
    idle.run(0, true);
    expect(written.mock.calls.length).toBe(2);
    editor.destroy();
  });

  it("the first document of a segment is digested once, for the segment that ended in it", async () => {
    const local = computeInThread(replayerFor(4));
    const digest = vi.fn(local.digest);
    const compute: EvidenceCompute = { ...local, digest };
    const recorder = new EvidenceRecorder(undefined, 4, undefined, compute, null);
    const editor = editorOf(4, "");
    const clock = { at: T0 };
    feed(editor, [recorder], clock);
    editor.view.dispatch(editor.state.tr.insertText("Prvi", editor.state.doc.content.size - 1));
    const first = await drainAll(recorder, { sequenceFrom: 1, predecessorSegmentHash: null });
    clock.at += 1000;
    editor.view.dispatch(editor.state.tr.insertText(" drugi", editor.state.doc.content.size - 1));
    const second = await drainAll(recorder, { sequenceFrom: 2, predecessorSegmentHash: first.segments[0]!.sha256 });
    editor.destroy();
    expect(first.segments).toHaveLength(1);
    expect(second.segments).toHaveLength(1);
    expect(second.segments[0]!.segment.initialDocumentHash).toBe(first.segments[0]!.segment.finalDocumentHash);
    // Before and after of the first segment, then only the after of the second.
    expect(digest).toHaveBeenCalledTimes(3);
  });
});

