// @vitest-environment node
import { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { describe, expect, it, vi } from "vitest";

import { revisionZeroDocumentV4 } from "../document/document/revision-zero";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { EvidenceRecorder, changeOf } from "./capture";
import {
  COMPUTE_WORKER_RESTARTS, answerComputeRequest, computeInThread, replayerFor, workerCompute,
  type ComputeRequest, type ComputeWorker, type EvidenceCompute,
} from "./evidence-compute";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV4 } from "./interop-v4";
import { createEditorExtensionsV4 } from "./schema";

const context = {
  documentId: "rad-izmisljeni", sessionId: "sesija-izmisljena", segmentId: "segment-izmisljeni",
  evidenceProfileId: "profil-izmisljeni", sequenceFrom: 1, predecessorSegmentHash: null,
};
const zero = revisionZeroDocumentV4() as unknown as JcsJsonValue;
const local = () => computeInThread(replayerFor(4));

type Listener = (event: { data?: unknown }) => void;

/** A worker that copies each message as the browser does and answers it with the worker's own code. */
function fakeWorker(behave: (request: ComputeRequest, emit: (type: string, data?: unknown) => void) => void = (request, emit) => {
  void answerComputeRequest(structuredClone(request)).then((response) => emit("message", structuredClone(response)));
}) {
  const listeners = new Map<string, Listener[]>();
  const emit = (type: string, data?: unknown) => {
    for (const listener of listeners.get(type) ?? []) listener({ data });
  };
  const worker = {
    posted: 0,
    terminated: false,
    postMessage(message: ComputeRequest) {
      worker.posted += 1;
      behave(message, emit);
    },
    addEventListener(type: string, listener: Listener) {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    terminate() {
      worker.terminated = true;
    },
  };
  return worker as typeof worker & ComputeWorker;
}

/** A timer that fires only when the test says so. */
function manualTimer() {
  const due = new Set<() => void>();
  return {
    set: (run: () => void) => (due.add(run), run),
    clear: (handle: unknown) => void due.delete(handle as () => void),
    fire: () => [...due].forEach((run) => run()),
    get size() {
      return due.size;
    },
  };
}

/** The same typed edits on a headless v4 editor, recorded with `compute`. */
async function record(compute: EvidenceCompute) {
  const editor = new Editor({
    element: null, extensions: createEditorExtensionsV4(), enableCoreExtensions: V4_CORE_EXTENSIONS,
    content: canonicalToTiptapV4(revisionZeroDocumentV4()),
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  const recorder = new EvidenceRecorder(undefined, 4, undefined, compute);
  let at = 0;
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const all: Transaction[] = [transaction, ...appendedTransactions];
    if (!all.some((tr) => tr.docChanged)) return;
    recorder.record(changeOf(all, "editor", at));
    at += 1000;
  });
  editor.view.dispatch(editor.state.tr.insertText("Izmišljeni tekst", 1));
  editor.view.dispatch(editor.state.tr.insertText(" i još malo", editor.state.doc.content.size - 1));
  recorder.close();
  const built = (await recorder.takeSegment(context))!;
  editor.destroy();
  return built;
}

describe("evidence compute (PERF-6)", () => {
  it("gives the same segment, byte for byte, in the worker and on this thread", async () => {
    const here = await record(local());
    const there = await record(workerCompute(() => fakeWorker(), 4, local()));
    expect(there).toEqual(here);
    expect(here.segment.finalDocumentHash).toMatch(/^[0-9a-f]{64}$/);

    const worker = fakeWorker();
    const compute = workerCompute(() => worker, 4, local());
    expect(await compute.replay(zero, here.segment)).toBe(here.segment.finalDocumentHash);
    expect(await compute.canonical(zero)).toBe(await local().canonical(zero));
    expect(worker.posted).toBe(2);
  });

  it("answers a document it cannot project with null, on both sides", async () => {
    const unnamed = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "x" }] }] };
    expect(await local().digest(unnamed, 4)).toBeNull();
    expect(await workerCompute(() => fakeWorker(), 4, local()).digest(unnamed, 4)).toBeNull();
  });

  it("rejects with the thread's own message when the work itself fails in the worker", async () => {
    const bad = { a: Number.NaN } as unknown as JcsJsonValue;
    const here = await local().canonical(bad).then(() => null, (error: Error) => error.message);
    expect(here).not.toBeNull();
    await expect(workerCompute(() => fakeWorker(), 4, local()).canonical(bad)).rejects.toThrow(here!);
  });

  it("runs on this thread for good when the worker cannot start", async () => {
    const compute = workerCompute(() => {
      throw new Error("refused by CSP");
    }, 4, local());
    expect(await compute.canonical(zero)).toBe(await local().canonical(zero));
  });

  it("runs owed work on this thread once the worker reports an error, and never posts again", async () => {
    let worker!: ReturnType<typeof fakeWorker>;
    worker = fakeWorker((_request, emit) => emit("error"));
    const compute = workerCompute(() => worker, 4, local());
    expect(await compute.canonical(zero)).toBe(await local().canonical(zero));
    expect(worker.terminated).toBe(true);
    await compute.canonical(zero);
    expect(worker.posted).toBe(1);
  });

  it.each([
    ["no ok field", (id: number): unknown => ({ id, findings: [] })],
    ["a refusal with no error text", (id: number): unknown => ({ id, ok: false })],
    ["an ok that is not a boolean", (id: number): unknown => ({ id, ok: "true", value: "x" })],
  ])("runs the owed call on this thread for good when the worker's answer has %s, and says so", async (_name, answer) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      const worker = fakeWorker((request, emit) => emit("message", answer(request.id)));
      const start = vi.fn(() => worker);
      const compute = workerCompute(start, 4, local());
      const marked = { ...(zero as Record<string, JcsJsonValue>), oznaka: "tajni-sadrzaj-izmisljen" };
      expect(await compute.canonical(marked)).toBe(await local().canonical(marked));
      expect(worker.terminated).toBe(true);
      expect(warn).toHaveBeenCalledTimes(1);
      const said = String(warn.mock.calls[0]?.[0]);
      expect(said).toContain("canonical");
      expect(said).not.toContain("tajni-sadrzaj-izmisljen");
      expect(warn.mock.calls[0]).toHaveLength(1);
      expect(await compute.canonical(zero)).toBe(await local().canonical(zero));
      expect(worker.posted).toBe(1);
      expect(start).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledTimes(1);
    } finally {
      warn.mockRestore();
    }
  });

  it("gives every call still owed its answer from this thread when the worker's answer is not a result", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    try {
      const timer = manualTimer();
      let emitLater!: (type: string, data?: unknown) => void;
      const worker = fakeWorker((_request, emit) => {
        emitLater = emit;
      });
      const compute = workerCompute(() => worker, 4, local(), timer);
      const first = compute.canonical(zero);
      const second = compute.canonical({ b: 1, a: 2 });
      // Both calls wait on the same timer callback, which the manual timer counts once.
      expect(timer.size).toBe(1);
      emitLater("message", { id: 1 });
      expect(await first).toBe(await local().canonical(zero));
      expect(await second).toBe(await local().canonical({ b: 1, a: 2 }));
      expect(timer.size).toBe(0);
    } finally {
      warn.mockRestore();
    }
  });

  it("gives every call still owed its answer from this thread when the worker dies between answers", async () => {
    const timer = manualTimer();
    let seen = 0;
    const worker = fakeWorker((request, emit) => {
      seen += 1;
      if (seen === 1) void answerComputeRequest(structuredClone(request)).then((response) => emit("message", response));
      if (seen === 3) queueMicrotask(() => emit("error"));
    });
    const compute = workerCompute(() => worker, 4, local(), timer);
    const answers = await Promise.all([compute.canonical(zero), compute.canonical({ b: 1, a: 2 }), compute.canonical([3, 1])]);
    expect(answers).toEqual([
      await local().canonical(zero), await local().canonical({ b: 1, a: 2 }), await local().canonical([3, 1]),
    ]);
    expect(worker.terminated).toBe(true);
    expect(timer.size).toBe(0);
    await compute.canonical(zero);
    expect(worker.posted).toBe(3);
  });

  it("falls back on a message the worker cannot read", async () => {
    const worker = fakeWorker((_request, emit) => emit("messageerror"));
    expect(await workerCompute(() => worker, 4, local()).canonical(zero)).toBe(await local().canonical(zero));
    expect(worker.terminated).toBe(true);
  });

  it("runs a value the worker cannot take here and keeps the worker for the next call", async () => {
    let calls = 0;
    const worker = fakeWorker((request, emit) => {
      calls += 1;
      if (calls === 1) throw new DOMException("could not be cloned", "DataCloneError");
      void answerComputeRequest(request).then((response) => emit("message", response));
    });
    const compute = workerCompute(() => worker, 4, local());
    expect(await compute.canonical(zero)).toBe(await local().canonical(zero));
    expect(worker.terminated).toBe(false);
    expect(await compute.canonical(zero)).toBe(await local().canonical(zero));
    expect(worker.posted).toBe(2);
  });

  it("takes a silent worker as broken and runs its work here", async () => {
    const timer = manualTimer();
    const worker = fakeWorker(() => {});
    const compute = workerCompute(() => worker, 4, local(), timer);
    const owed = compute.canonical(zero);
    expect(timer.size).toBe(1);
    timer.fire();
    expect(await owed).toBe(await local().canonical(zero));
    expect(worker.terminated).toBe(true);
    expect(timer.size).toBe(0);
  });

  it("starts a fresh worker for the call after a silent one (PERF-8)", async () => {
    const timer = manualTimer();
    const workers = [fakeWorker(() => {}), fakeWorker()];
    const start = vi.fn(() => workers[start.mock.calls.length - 1]!);
    const compute = workerCompute(start, 4, local(), timer);
    const owed = compute.canonical(zero);
    timer.fire();
    expect(await owed).toBe(await local().canonical(zero));
    expect(start).toHaveBeenCalledTimes(1);
    expect(await compute.canonical(zero)).toBe(await local().canonical(zero));
    expect(start).toHaveBeenCalledTimes(2);
    expect(workers[1]!.posted).toBe(1);
    expect(workers[1]!.terminated).toBe(false);
  });

  it("keeps to this thread for good once the worker stays silent past its restarts (PERF-8)", async () => {
    const timer = manualTimer();
    const start = vi.fn(() => fakeWorker(() => {}));
    const compute = workerCompute(start, 4, local(), timer);
    for (let silence = 0; silence <= COMPUTE_WORKER_RESTARTS; silence += 1) {
      const owed = compute.canonical(zero);
      timer.fire();
      expect(await owed).toBe(await local().canonical(zero));
    }
    expect(start).toHaveBeenCalledTimes(COMPUTE_WORKER_RESTARTS + 1);
    expect(await compute.canonical(zero)).toBe(await local().canonical(zero));
    expect(start).toHaveBeenCalledTimes(COMPUTE_WORKER_RESTARTS + 1);
    expect(timer.size).toBe(0);
  });

  it("starts no worker again after an error, a failed start or close() (PERF-8)", async () => {
    const failing = vi.fn(() => fakeWorker((_request, emit) => emit("error")));
    const afterError = workerCompute(failing, 4, local());
    await afterError.canonical(zero);
    await afterError.canonical(zero);
    expect(failing).toHaveBeenCalledTimes(1);

    const refused = vi.fn((): ComputeWorker => {
      throw new Error("refused by CSP");
    });
    const afterRefusal = workerCompute(refused, 4, local());
    await afterRefusal.canonical(zero);
    expect(refused).toHaveBeenCalledTimes(1);

    const answering = vi.fn(() => fakeWorker());
    const closed = workerCompute(answering, 4, local());
    closed.close();
    closed.close();
    expect(await closed.canonical(zero)).toBe(await local().canonical(zero));
    expect(answering).toHaveBeenCalledTimes(1);
  });

  it("ignores a late error of a worker it has already stopped (PERF-8)", async () => {
    const timer = manualTimer();
    let emitOld!: (type: string) => void;
    const workers = [fakeWorker((_request, emit) => void (emitOld = emit)), fakeWorker()];
    const start = vi.fn(() => workers[start.mock.calls.length - 1]!);
    const compute = workerCompute(start, 4, local(), timer);
    const owed = compute.canonical(zero);
    timer.fire();
    await owed;
    await compute.canonical(zero);
    emitOld("error");
    await compute.canonical(zero);
    expect(workers[1]!.terminated).toBe(false);
    expect(workers[1]!.posted).toBe(2);
  });

  it("clears the timeout of an answered call", async () => {
    const timer = manualTimer();
    await workerCompute(() => fakeWorker(), 4, local(), timer).canonical(zero);
    expect(timer.size).toBe(0);
  });

  it("finishes owed work on this thread when closed", async () => {
    const worker = fakeWorker(() => {});
    const compute = workerCompute(() => worker, 4, local(), manualTimer());
    const owed = compute.canonical(zero);
    compute.close();
    expect(await owed).toBe(await local().canonical(zero));
    expect(worker.terminated).toBe(true);
  });

  it("ignores an answer to no call", async () => {
    const spy = vi.fn();
    const worker = fakeWorker((request, emit) => {
      emit("message", { id: 999, ok: true, value: "stranger" });
      void answerComputeRequest(request).then((response) => emit("message", response));
    });
    const value = await workerCompute(() => worker, 4, local()).canonical(zero).then((v) => (spy(v), v));
    expect(value).toBe(await local().canonical(zero));
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
