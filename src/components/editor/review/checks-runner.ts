// PERF-12: the text checks of a whole work take about 100 ms on 27 000 words, so they run in a worker, off the thread
// that draws the letters. The worker runs the same `runChecks`; without a worker, or once it fails, they run here.
import { checkSteps, runChecks, type CheckOptions, type Finding } from "./checks";
import type { ReviewDoc } from "./model";

export type ChecksRequest = {
  readonly id: number;
  readonly doc: ReviewDoc;
  readonly enabled: readonly string[] | null;
  readonly options: CheckOptions;
};
export type ChecksMessage = ChecksRequest | { readonly cancel: number };
export type ChecksResponse = { readonly id: number; readonly findings: Finding[] } | { readonly id: number; readonly failed: true };

/** The part of a Worker the runner uses, so a test can stand in for it. */
export type ChecksWorker = {
  postMessage(request: ChecksMessage): void;
  addEventListener(type: "message", listener: (event: MessageEvent<ChecksResponse>) => void): void;
  addEventListener(type: "error" | "messageerror", listener: () => void): void;
  terminate(): void;
};

/** Synchronous equivalent used by the worker stand-in. */
export function answerChecksRequest(request: ChecksRequest): ChecksResponse {
  try {
    return { id: request.id, findings: runChecks(request.doc, request.enabled, request.options) };
  } catch {
    return { id: request.id, failed: true };
  }
}

/** Let cancel messages through on long runs only. Keep the worker (and Lekta's paragraph cache) alive. */
export function checksHandler(reply: (answer: ChecksResponse) => void, now = () => performance.now()) {
  const active = new Set<number>();
  return async (message: ChecksMessage) => {
    if ("cancel" in message) {
      active.delete(message.cancel);
      return;
    }
    const { id, doc, enabled, options } = message;
    active.add(id);
    let response: ChecksResponse;
    try {
      const steps = checkSteps(doc, enabled, options);
      let start = now();
      let result = steps.next();
      while (!result.done) {
        if (now() - start >= 12) {
          // A microtask alone would not receive a worker message.
          await new Promise<void>((resume) => setTimeout(resume, 0));
          if (!active.has(id)) break;
          start = now();
        }
        result = steps.next();
      }
      // Acknowledge cancellation too, so the runner can post the newest request of this slot.
      response = { id, findings: result.done ? result.value : [] };
    } catch {
      response = { id, failed: true };
    }
    active.delete(id);
    try {
      reply(response);
    } catch {
      // If the findings could not be cloned, ask the page to compute just this request.
      reply({ id, failed: true });
    }
  };
}

export type ChecksRunner = {
  /**
   * The findings of `doc`. Runs of one `slot` (one panel) never queue up in the worker: while one is being made, only
   * the newest next one waits, and every run it replaced gets that newest answer (PERF-12B). An aborted caller gets [] and stops sharing the run.
   */
  run(doc: ReviewDoc, enabled: readonly string[] | null, options: CheckOptions, slot?: string, signal?: AbortSignal): Promise<Finding[]>;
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
      if (!done.length) continue;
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
      if (asked.done.length) {
        const findings = "findings" in answer ? answer.findings : here(asked.request);
        asked.done.forEach((d) => d(findings));
      }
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
    run(doc, enabled, options, slot, signal) {
      if (signal?.aborted) return Promise.resolve([]);
      const request: ChecksRequest = { id: (next += 1), doc, enabled, options };
      const there = started();
      if (!there) return Promise.resolve(here(request));
      return new Promise<Finding[]>((resolve) => {
        const defer = slot !== undefined && busy(slot);
        // Keep this group stable when replacing its document: each listener can withdraw independently.
        const asked: Asked = (defer ? held.get(slot) : undefined) ?? { request, done: [], slot };
        asked.request = request;
        const done: Done = (findings) => {
          signal?.removeEventListener("abort", cancel);
          resolve(findings);
        };
        const cancel = () => {
          asked.done = asked.done.filter((d) => d !== done);
          done([]);
          if (asked.done.length) return;
          if (slot !== undefined && held.get(slot) === asked) {
            held.delete(slot);
            return;
          }
          try {
            there.postMessage({ cancel: asked.request.id });
          } catch {
            fail();
          }
        };
        asked.done.push(done);
        signal?.addEventListener("abort", cancel, { once: true });
        if (defer) held.set(slot, asked);
        else post(there, asked);
      });
    },
    stop: settleHere,
  };
}
