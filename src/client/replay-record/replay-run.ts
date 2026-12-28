import { budgetedPause, nextTask } from "../../../packages/editor-core/src/editor/main-thread-pause";
import { startReplayWorker } from "../evidence-worker-start";
import { replayStepsFor } from "./replay-format";
import { buildReplayPlayer, playerOf, type ReplayPlayer, type ReplayRecord } from "./replay-player";
import { openTimeline, type ReplayProgress, type ReplayTimelineFailure } from "./replay-timeline";

/**
 * Where a record is checked and replayed (REPRO-BRZINA-WEB, PR B): in a worker of its own, so the page stays usable, and
 * on the page when there is no worker or it does not answer. Both sides run `buildReplayTimeline` over the whole record,
 * so no check is left out on either, and a player is made only from a finished answer, never from a part of one.
 */

/** What of a `Worker` the page uses; tests give a fake. */
export interface ReplayWorker {
  postMessage(record: ReplayRecord): void;
  addEventListener(type: "message" | "error" | "messageerror", listener: (event: { data?: unknown }) => void): void;
  terminate(): void;
}

/** A worker that says nothing for this long is stopped and the page does the work. */
export const REPLAY_WORKER_SILENCE_MS = 30_000;

const FAILURES: ReadonlySet<unknown> = new Set<ReplayTimelineFailure>(
  ["invalid_segment", "chain_mismatch", "document_mismatch", "invalid_document", "unsupported_format", "step_failed"]);

/** The player of the worker's answer; `null` when it is not an answer to this record. */
function opened(record: ReplayRecord, answer: unknown): ReplayPlayer | null {
  if (typeof answer !== "object" || answer === null || !("ok" in answer)) return null;
  if (answer.ok === false) {
    if (!("reason" in answer) || !FAILURES.has(answer.reason)) return null;
    const reason = answer.reason as ReplayTimelineFailure;
    if (!("segment" in answer) || answer.segment === undefined) return { ok: false, reason };
    const segment = answer.segment;
    if (typeof segment !== "number" || !Number.isInteger(segment) || segment < 0 || segment >= record.segments.length) return null;
    return { ok: false, reason, segment };
  }
  const timeline = openTimeline(answer);
  if (timeline === null || timeline.segmentHashes.length !== record.segments.length ||
      timeline.segmentHashes.at(-1) !== record.head?.segmentHash) return null;
  return playerOf(record, timeline);
}

/** The player from a worker, or `null` when the page has to do the work itself. */
function fromWorker(record: ReplayRecord, start: () => ReplayWorker, progress: ReplayProgress | undefined): Promise<ReplayPlayer | null> {
  return new Promise((resolve) => {
    let worker: ReplayWorker | null = null;
    let silence: ReturnType<typeof setTimeout> | undefined;
    let over = false;
    const finish = (player: ReplayPlayer | null) => {
      if (over) return;
      over = true;
      clearTimeout(silence);
      worker?.terminate();
      resolve(player);
    };
    const listen = () => {
      clearTimeout(silence);
      silence = setTimeout(() => finish(null), REPLAY_WORKER_SILENCE_MS);
    };
    try {
      worker = start();
      worker.addEventListener("message", ({ data }) => {
        if (over) return;
        const message = data as { [K in "kind" | "done" | "total" | "answer"]?: unknown } | null | undefined;
        if (message?.kind === "progress" && typeof message.done === "number" && typeof message.total === "number") {
          listen();
          progress?.(message.done, message.total);
          return;
        }
        let player: ReplayPlayer | null = null;
        try {
          if (message?.kind === "answer") player = opened(record, message.answer);
        } catch {
          // An answer that cannot be read is no answer.
        }
        finish(player);
      });
      worker.addEventListener("error", () => finish(null));
      worker.addEventListener("messageerror", () => finish(null));
      listen();
      worker.postMessage(record);
    } catch {
      finish(null);
    }
  });
}

/** The checked player of a whole record, or why there is none. */
export async function runReplay(
  record: ReplayRecord, progress?: ReplayProgress, start: () => ReplayWorker = startReplayWorker,
): Promise<ReplayPlayer> {
  const steps = replayStepsFor(record);
  if (steps === null) return { ok: false, reason: "unsupported_format" };
  return (await fromWorker(record, start, progress)) ??
    buildReplayPlayer(record, steps, { pause: budgetedPause({ nextTask }), ...(progress && { progress }) });
}
