import type { ReplayStepReplayer } from "./replay-timeline";
import { createBrowserReplayStepsV1, createBrowserReplayStepsV3, createBrowserReplayStepsV4, createBrowserReplayStepsV5 } from "./replay-steps";

/** The step formats the replay reads, each with the replayer of its document schema (INT-23). */
const STEP_REPLAYERS: Readonly<Record<string, () => ReplayStepReplayer<unknown>>> = {
  "ductus-edit-steps-v1": createBrowserReplayStepsV1 as () => ReplayStepReplayer<unknown>,
  "ductus-edit-steps-v3": createBrowserReplayStepsV3 as () => ReplayStepReplayer<unknown>,
  "ductus-edit-steps-v4": createBrowserReplayStepsV4 as () => ReplayStepReplayer<unknown>,
  "ductus-edit-steps-v5": createBrowserReplayStepsV5 as () => ReplayStepReplayer<unknown>,
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * The replayer of the work's schema, named by the step format of its first
 * segment; `null` for a format the replay does not read or a first segment
 * with no format. Nothing is trusted here: the timeline still checks the
 * chain, that every segment has this same format and that the start document
 * is one of this schema, and fails closed otherwise. An empty record is read
 * as before, with the v1 replayer.
 */
export function replayStepsFor(record: { readonly segments: readonly string[] }): ReplayStepReplayer<unknown> | null {
  const first = record.segments[0];
  if (first === undefined) return STEP_REPLAYERS["ductus-edit-steps-v1"]!();
  let format: unknown;
  try {
    const segment: unknown = JSON.parse(first);
    const context = isObject(segment) ? segment.captureContext : undefined;
    format = isObject(context) ? context.transactionFormat : undefined;
  } catch {
    return null;
  }
  return typeof format === "string" && Object.hasOwn(STEP_REPLAYERS, format) ? STEP_REPLAYERS[format]!() : null;
}
