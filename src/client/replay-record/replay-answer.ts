import { replayStepsFor } from "./replay-format";
import type { ReplayRecord } from "./replay-player";
import { buildReplayTimeline, packTimeline, type PackedTimeline, type ReplayTimelineFailure } from "./replay-timeline";

// The worker's side of replay-run.ts, apart from it so that the worker's own build never holds the code that starts workers.

export type ReplayAnswer = PackedTimeline | { ok: false; reason: ReplayTimelineFailure };
export type ReplayWorkerMessage =
  | { readonly kind: "progress"; readonly done: number; readonly total: number }
  | { readonly kind: "answer"; readonly answer: ReplayAnswer }
  /** The work threw; the page runs it again and meets the same error itself. */
  | { readonly kind: "failed" };

/** No break between sessions: the time between segments is never compared (D-239). */
const inputOf = (record: ReplayRecord) => ({ ...record, sessionBreakAboveMinutes: Number.POSITIVE_INFINITY });

/** The worker's side: progress at most once for every hundredth of the record, then one answer. */
export async function answerReplay(record: ReplayRecord, say: (message: ReplayWorkerMessage) => void): Promise<void> {
  try {
    const steps = replayStepsFor(record);
    if (steps === null) return say({ kind: "answer", answer: { ok: false, reason: "unsupported_format" } });
    let said = -1;
    const timeline = await buildReplayTimeline(inputOf(record), steps, {
      progress: (done, total) => {
        const hundredth = total === 0 ? 100 : Math.floor((done / total) * 100);
        if (hundredth === said) return;
        said = hundredth;
        say({ kind: "progress", done, total });
      },
    });
    say({ kind: "answer", answer: timeline.ok ? packTimeline(timeline) : timeline });
  } catch {
    say({ kind: "failed" });
  }
}
