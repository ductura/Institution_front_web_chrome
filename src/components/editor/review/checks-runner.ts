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
  run(doc: ReviewDoc, enabled: readonly string[] | null, options: CheckOptions): Promise<Finding[]>;
  stop(): void;
};

/** Runs the checks in one worker started on first use; any failure of the worker moves this and later runs here. */
export function checksRunner(start: (() => ChecksWorker) | null): ChecksRunner {
  let worker: ChecksWorker | null = null;
  let broken = start === null;
  let next = 0;
  const waiting = new Map<number, { request: ChecksRequest; done: (findings: Finding[]) => void }>();
  const here = (request: ChecksRequest) => runChecks(request.doc, request.enabled, request.options);
  const fail = () => {
    broken = true;
    worker?.terminate();
    worker = null;
    for (const { request, done } of waiting.values()) done(here(request));
    waiting.clear();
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
      asked.done("findings" in answer ? answer.findings : here(asked.request));
    });
    worker.addEventListener("error", fail);
    worker.addEventListener("messageerror", fail);
    return worker;
  };
  return {
    run(doc, enabled, options) {
      const request: ChecksRequest = { id: (next += 1), doc, enabled, options };
      const there = started();
      if (!there) return Promise.resolve(here(request));
      return new Promise<Finding[]>((done) => {
        waiting.set(request.id, { request, done });
        try {
          there.postMessage(request);
        } catch {
          fail();
        }
      });
    },
    stop() {
      worker?.terminate();
      worker = null;
      waiting.clear();
    },
  };
}
