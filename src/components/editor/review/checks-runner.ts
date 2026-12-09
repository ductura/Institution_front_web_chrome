// PERF-12: the text checks of a whole work take about 100 ms on 27 000 words, so they run in a worker, off the thread
// that draws the letters. The worker runs the same `runChecks`; without a worker, or once it fails, they run here.
import { runChecks, type CheckOptions, type Finding } from "./checks";
import type { ReviewDoc } from "./model";

export type ChecksRequest = {
  readonly id: number;
  readonly doc: ReviewDoc;
  readonly enabled: readonly string[] | null;
  readonly options: CheckOptions;
};
export type ChecksResponse = { readonly id: number; readonly findings: Finding[] } | { readonly id: number; readonly failed: true };

/** The part of a Worker the runner uses, so a test can stand in for it. */
export type ChecksWorker = {
  postMessage(request: ChecksRequest): void;
  addEventListener(type: "message", listener: (event: MessageEvent<ChecksResponse>) => void): void;
  addEventListener(type: "error" | "messageerror", listener: () => void): void;
  terminate(): void;
};

/** The worker's whole work: one request, one answer; a failure is answered too, so the page falls back. */
export function answerChecksRequest(request: ChecksRequest): ChecksResponse {
  try {
    return { id: request.id, findings: runChecks(request.doc, request.enabled, request.options) };
  } catch {
    return { id: request.id, failed: true };
  }
}

export type ChecksRunner = {
  /**
   * The findings of `doc`. Runs of one `slot` (one panel) never queue up in the worker: while one is being made, only
   * the newest next one waits, and every run it replaced gets that newest answer (PERF-12B).
   */
  run(doc: ReviewDoc, enabled: readonly string[] | null, options: CheckOptions, slot?: string): Promise<Finding[]>;
  /** Ends the worker; every run still waiting is answered here, and the next run starts a new worker. */
  stop(): void;
};

type Done = (findings: Finding[]) => void;
type Asked = { request: ChecksRequest; done: Done[]; slot: string | undefined };

/** Runs the checks in one worker started on first use; any failure of the worker moves this and later runs here. */
export function checksRunner(start: (() => ChecksWorker) | null): ChecksRunner {
  let worker: ChecksWorker | null = null;
  let broken = start === null;
  let next = 0;
  /** Posted to the worker, by request id. */
  const waiting = new Map<number, Asked>();
  /** Per slot, the newest run held back while that slot has one in the worker. */
  const held = new Map<string, Asked>();
  const here = (request: ChecksRequest) => runChecks(request.doc, request.enabled, request.options);
  /** Answers every waiting and held run here. */
  const settleHere = () => {
    const all = [...waiting.values(), ...held.values()];
    waiting.clear();
    held.clear();
    worker?.terminate();
    worker = null;
    for (const { request, done } of all) {
      const findings = here(request);
      done.forEach((d) => d(findings));
    }
  };
  const fail = () => {
    broken = true;
    settleHere();
  };
  const busy = (slot: string) => [...waiting.values()].some((asked) => asked.slot === slot);
  const post = (there: ChecksWorker, asked: Asked) => {
    waiting.set(asked.request.id, asked);
    try {
      there.postMessage(asked.request);
    } catch {
      fail();
    }
  };
  const started = (): ChecksWorker | null => {
    if (worker || broken) return worker;
    try {
      worker = start!();
    } catch {
      broken = true;
      return null;
    }
    worker.addEventListener("message", (event) => {
      const answer = event.data;
      const asked = waiting.get(answer.id);
      if (!asked) return;
      waiting.delete(answer.id);
      const findings = "findings" in answer ? answer.findings : here(asked.request);
      asked.done.forEach((d) => d(findings));
      const later = asked.slot === undefined ? undefined : held.get(asked.slot);
      if (later && worker) {
        held.delete(asked.slot!);
        post(worker, later);
      }
    });
    worker.addEventListener("error", fail);
    worker.addEventListener("messageerror", fail);
    return worker;
  };
  return {
    run(doc, enabled, options, slot) {
      const request: ChecksRequest = { id: (next += 1), doc, enabled, options };
      const there = started();
      if (!there) return Promise.resolve(here(request));
      return new Promise<Finding[]>((done) => {
        if (slot !== undefined && busy(slot)) {
          // Only the newest run of the slot waits; the ones it replaces get its answer.
          held.set(slot, { request, done: [...(held.get(slot)?.done ?? []), done], slot });
          return;
        }
        post(there, { request, done: [done], slot });
      });
    },
    stop: settleHere,
  };
}
