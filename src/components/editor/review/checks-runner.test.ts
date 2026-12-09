import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

import { runChecks } from "./checks";
import { answerChecksRequest, checksRunner, type ChecksRequest, type ChecksResponse, type ChecksWorker } from "./checks-runner";
import { reviewDocOf } from "./model";

// PERF-12: the checks worker gives the same findings as the checks here, and any failure of it falls back to here.
const doc = reviewDocOf([
  { kind: "heading", text: "Uvod", level: 1 },
  { kind: "paragraph", text: "Izmišljeni grad ima 12 000 stanovnika i uvijek je bio super mjesto [?]." },
]);
const expected = runChecks(doc, null, {});

/** A worker that answers with `answer` on the next turn, or not at all. */
function fakeWorker(answer: ((request: ChecksRequest) => ChecksResponse | null) = answerChecksRequest) {
  const listeners: Record<string, ((event: { data: ChecksResponse }) => void)[]> = {};
  const worker = {
    posted: [] as ChecksRequest[],
    terminate: vi.fn(),
    addEventListener: (type: string, listener: (event: { data: ChecksResponse }) => void) => { (listeners[type] ??= []).push(listener); },
    postMessage(request: ChecksRequest) {
      worker.posted.push(request);
      const response = answer(structuredClone(request));
      if (response) setTimeout(() => listeners.message?.forEach((l) => l({ data: structuredClone(response) })), 0);
    },
    fire: (type: "error" | "messageerror") => listeners[type]?.forEach((l) => l({ data: undefined as never })),
  };
  return worker;
}
const asWorker = (w: ReturnType<typeof fakeWorker>) => w as unknown as ChecksWorker;

describe("checksRunner", () => {
  it("answers from the worker with the findings the checks make here", async () => {
    expect(expected.length).toBeGreaterThan(0);
    const worker = fakeWorker();
    const start = vi.fn(() => asWorker(worker));
    const runner = checksRunner(start);
    expect(await runner.run(doc, null, {})).toEqual(expected);
    expect(await runner.run(doc, ["hole"], {})).toEqual(runChecks(doc, ["hole"], {}));
    expect(start).toHaveBeenCalledTimes(1);
    expect(worker.posted.map((r) => r.id)).toEqual([1, 2]);
  });

  it("each answer goes to its own request", async () => {
    const runner = checksRunner(() => asWorker(fakeWorker()));
    const [all, holes] = await Promise.all([runner.run(doc, null, {}), runner.run(doc, ["hole"], {})]);
    expect(all).toEqual(expected);
    expect(holes.every((f) => f.kind === "hole")).toBe(true);
  });

  it("without a worker, or when it cannot start, runs here", async () => {
    expect(await checksRunner(null).run(doc, null, {})).toEqual(expected);
    const start = vi.fn(() => { throw new Error("no worker"); });
    const runner = checksRunner(start);
    expect(await runner.run(doc, null, {})).toEqual(expected);
    expect(await runner.run(doc, null, {})).toEqual(expected);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it.each(["error", "messageerror"] as const)("a worker %s answers the waiting run here and every later run too", async (type) => {
    const worker = fakeWorker(() => null);
    const runner = checksRunner(() => asWorker(worker));
    const waiting = runner.run(doc, null, {});
    worker.fire(type);
    expect(await waiting).toEqual(expected);
    expect(worker.terminate).toHaveBeenCalled();
    expect(await runner.run(doc, null, {})).toEqual(expected);
    expect(worker.posted).toHaveLength(1);
  });

  it("a failed answer is made here", async () => {
    const runner = checksRunner(() => asWorker(fakeWorker((r) => ({ id: r.id, failed: true }))));
    expect(await runner.run(doc, null, {})).toEqual(expected);
  });

  it("a post that throws falls back here", async () => {
    const worker = fakeWorker();
    worker.postMessage = () => { throw new DataCloneError(); };
    expect(await checksRunner(() => asWorker(worker)).run(doc, null, {})).toEqual(expected);
  });
});

class DataCloneError extends Error {}

describe("answerChecksRequest", () => {
  it("answers a broken request with a failure, not a throw", () => {
    expect(answerChecksRequest({ id: 7, doc: null as never, enabled: null, options: {} })).toEqual({ id: 7, failed: true });
  });
});

it("the checks import nothing of the editor at run time, so the worker stays small", () => {
  for (const file of ["checks.ts", "checks-runner.ts", "words.ts"]) {
    const text = readFileSync(join(__dirname, file), "utf8");
    const runtime = [...text.matchAll(/^import (?!type )[^;]*from "([^"]+)"/gm)].map((m) => m[1]);
    expect(runtime.filter((from) => from !== "./checks" && from !== "./words"), file).toEqual([]);
  }
});
