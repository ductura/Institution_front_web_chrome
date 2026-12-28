import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

import { runChecks } from "./checks";
import { answerChecksRequest, checksHandler, checksRunner, type ChecksMessage, type ChecksRequest, type ChecksResponse, type ChecksWorker } from "./checks-runner";
import { reviewDocOf } from "./model";
import * as lekta from "../../../../packages/app/src/host/editor/lekta-core/lekta-advice.mjs";

vi.mock("../../../../packages/app/src/host/editor/lekta-core/lekta-advice.mjs", { spy: true });

// PERF-12: the checks worker gives the same findings as the checks here, and any failure of it falls back to here.
const doc = reviewDocOf([
  { kind: "heading", text: "Uvod", level: 1 },
  { kind: "paragraph", text: "Ogledni grad ima 12 000 stanovnika i uvijek je bio super mjesto [?]." },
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
    respond: (data: ChecksResponse) => listeners.message?.forEach((l) => l({ data })),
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

describe("checksRunner slots (PERF-12B)", () => {
  /** A worker that answers only when told to, oldest request first. */
  function heldWorker() {
    const queue: ChecksRequest[] = [];
    const worker = fakeWorker((request) => { queue.push(request); return null; });
    const listeners: ((event: { data: ChecksResponse }) => void)[] = [];
    worker.addEventListener = (type: string, listener: (event: { data: ChecksResponse }) => void) => { if (type === "message") listeners.push(listener); };
    const answerNext = () => { const request = queue.shift()!; listeners.forEach((l) => l({ data: answerChecksRequest(request) })); };
    return { worker, answerNext };
  }

  it("one run per slot is in the worker; the newest waiting run is the only one posted next, and all it replaced get its answer", async () => {
    const { worker, answerNext } = heldWorker();
    const runner = checksRunner(() => asWorker(worker));
    const first = runner.run(doc, null, {}, "pregled");
    const stale = runner.run(doc, ["hole"], {}, "pregled");
    const newest = runner.run(doc, null, {}, "pregled");
    const other = runner.run(doc, ["hole"], {}, "sitnice");
    expect(worker.posted.map((r) => r.id)).toEqual([1, 4]);
    answerNext();
    expect(await first).toEqual(expected);
    expect(worker.posted.map((r) => r.id)).toEqual([1, 4, 3]);
    answerNext();
    expect((await other).every((f) => f.kind === "hole")).toBe(true);
    answerNext();
    expect(await stale).toEqual(expected);
    expect(await newest).toEqual(expected);
  });

  it("stops a stale scan mid-document without losing Sitnice or the newest Pregled", async () => {
    const worker = fakeWorker();
    // Force a worker turn at every checkpoint, independently of wall time.
    let clock = 0;
    const handle = checksHandler(worker.respond, () => (clock += 100));
    const received: ChecksMessage[] = [];
    worker.postMessage = (message: ChecksMessage) => {
      received.push(message);
      void handle(message);
    };
    const runner = checksRunner(() => asWorker(worker));
    const read = new Set<number>();
    const long = { ...doc, blocks: Array.from({ length: 256 }, (_, i) => ({
      ...doc.blocks[1]!,
      get text() { read.add(i); return "Ogledni odlomak [?]."; },
    })) };
    const obsolete = new AbortController();
    const first = runner.run(long, null, {}, "pregled", obsolete.signal);
    const other = runner.run(doc, ["hole"], {}, "sitnice");
    const count = read.size;
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThan(long.blocks.length);
    obsolete.abort();
    const skipped = new AbortController();
    const pending = runner.run(long, null, {}, "pregled", skipped.signal);
    skipped.abort();
    const enabled = ["hole", "lang", "numcons", "cite", "str"];
    const newest = runner.run(doc, enabled, {}, "pregled");
    expect(await first).toEqual([]);
    expect(await pending).toEqual([]);
    expect(await other).toEqual(runChecks(doc, ["hole"], {}));
    expect(await newest).toEqual(runChecks(doc, enabled, {}));
    expect(read.size).toBe(count);
    expect(received.map((m) => "cancel" in m ? `cancel ${m.cancel}` : m.id)).toEqual([1, 2, "cancel 1", 4]);
    expect(worker.terminate).not.toHaveBeenCalled();
  });

  it.each(["grammar", "numbers"])("stops advice after the first %s batch, then answers the edited work", async (phase) => {
    const paragraphs = Array.from({ length: 65 }, (_, i) => ({
      kind: "paragraph" as const, text: `Primjer ${phase === "grammar" ? i : i + 100} sa autorom.`, id: `p${i}`,
    }));
    const enabled = ["lang", "numcons", "cite"];
    const worker = fakeWorker();
    vi.mocked(lekta.grammarLint).mockClear();
    vi.mocked(lekta.analyzeNumericConsistency).mockClear();
    vi.mocked(lekta.submissionLint).mockClear();
    // Only the first batch of the chosen phase exceeds the worker's time budget.
    const reached = phase === "grammar" ? lekta.grammarLint : lekta.analyzeNumericConsistency;
    const handle = checksHandler(worker.respond, () => vi.mocked(reached).mock.calls.length ? 20 : 0);
    worker.postMessage = (message: ChecksMessage) => { void handle(message); };
    const runner = checksRunner(() => asWorker(worker));
    const obsolete = new AbortController();
    const first = runner.run(reviewDocOf(paragraphs), enabled, {}, "pregled", obsolete.signal);
    expect(reached).toHaveBeenCalledTimes(1);
    obsolete.abort();
    expect(await first).toEqual([]);
    if (phase === "grammar") {
      expect(vi.mocked(lekta.grammarLint).mock.calls[0]![0].length).toBeLessThan(paragraphs.length);
      expect(lekta.analyzeNumericConsistency).not.toHaveBeenCalled();
    }
    expect(lekta.submissionLint).not.toHaveBeenCalled();
    const edited = reviewDocOf([{ kind: "paragraph", text: "Novi uvod." }, ...paragraphs.slice(1).reverse()]);
    const findings = await runner.run(edited, enabled, {}, "pregled");
    expect(lekta.submissionLint).toHaveBeenCalledTimes(1);
    expect(findings).toEqual(runChecks(edited, enabled, {}));
    expect(findings.filter((f) => f.kind === "lang").map((f) => f.blockId)).toEqual(edited.blocks.slice(1).map((b) => b.id));
    expect(worker.terminate).not.toHaveBeenCalled();
  });

  it("falls back for an unsendable result and releases the slot for the next run", async () => {
    const worker = fakeWorker();
    const reply = vi.fn(worker.respond).mockImplementationOnce(() => { throw new DataCloneError(); });
    const handle = checksHandler(reply, () => 0);
    worker.postMessage = (message: ChecksMessage) => { void handle(message); };
    const runner = checksRunner(() => asWorker(worker));
    expect(await runner.run(doc, null, {}, "pregled")).toEqual(expected);
    expect(reply).toHaveBeenNthCalledWith(2, { id: 1, failed: true });
    expect(await runner.run(doc, ["hole"], {}, "pregled")).toEqual(runChecks(doc, ["hole"], {}));
    expect(reply).toHaveBeenCalledTimes(3);
    expect(worker.terminate).not.toHaveBeenCalled();
  });

  it("propagates a broken reply channel to the worker error handler", async () => {
    const reply = vi.fn(() => { throw new DataCloneError(); });
    const handle = checksHandler(reply, () => 0);
    await expect(handle({ id: 7, doc, enabled: null, options: {} })).rejects.toBeInstanceOf(DataCloneError);
    expect(reply).toHaveBeenNthCalledWith(2, { id: 7, failed: true });
  });

  it("does not recompute an aborted request on worker failure", async () => {
    const worker = fakeWorker(() => null);
    const runner = checksRunner(() => asWorker(worker));
    const controller = new AbortController();
    const obsolete = runner.run(null as never, null, {}, "pregled", controller.signal);
    controller.abort();
    const live = runner.run(doc, null, {}, "pregled");
    worker.fire("error");
    expect(await obsolete).toEqual([]);
    expect(await live).toEqual(expected);
  });

  it("stop answers every waiting and held run here, and the next run starts a new worker", async () => {
    const workers: ReturnType<typeof heldWorker>[] = [];
    const runner = checksRunner(() => { const w = heldWorker(); workers.push(w); return asWorker(w.worker); });
    const posted = runner.run(doc, null, {}, "pregled");
    const held = runner.run(doc, null, {}, "pregled");
    runner.stop();
    expect(await posted).toEqual(expected);
    expect(await held).toEqual(expected);
    expect(workers[0]!.worker.terminate).toHaveBeenCalled();
    const again = runner.run(doc, null, {}, "pregled");
    expect(workers).toHaveLength(2);
    workers[1]!.answerNext();
    expect(await again).toEqual(expected);
  });
});

describe("answerChecksRequest", () => {
  it("answers a broken request with a failure, not a throw", () => {
    expect(answerChecksRequest({ id: 7, doc: null as never, enabled: null, options: {} })).toEqual({ id: 7, failed: true });
  });
});

it("the checks import nothing of the editor at run time, so the worker stays small", () => {
  for (const file of ["checks.ts", "checks-runner.ts", "words.ts"]) {
    const text = readFileSync(join(__dirname, file), "utf8");
    const runtime = [...text.matchAll(/^import (?!type )[^;]*from "([^"]+)"/gm)].map((m) => m[1]);
    expect(runtime.filter((from) => from !== "./checks" && from !== "./words" && from !== ADVICE), file).toEqual([]);
  }
  // WEB-LEKTA-SAVJETI: Lekta's advice is the one import from outside, and it brings only Lekta's own checks.
  const lektaCore = join(__dirname, "../../../../packages/app/src/host/editor/lekta-core");
  const importsOf = (file: string) => [...readFileSync(join(lektaCore, file), "utf8").matchAll(/^(?:import|export) (?!type )[^;]*from "([^"]+)"/gm)].map((m) => m[1]);
  expect(importsOf("advice.ts")).toEqual(["./lekta-advice.mjs", "./references-heading"]);
  expect(importsOf("references-heading.ts")).toEqual([]);
  expect(importsOf("lekta-advice.mjs").every((from) => from!.startsWith("../../../../../lekta/src/audits/"))).toBe(true);
});
const ADVICE = "../../../../packages/app/src/host/editor/lekta-core/advice";
