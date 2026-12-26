import { CAPTION_SECONDS, type CaptionReview } from "./captioned";
import { quickPlan } from "./quick-plan";

export function schedule(total: number, seconds: number | CaptionReview, events: { index: number; weight: number }[],
  ends: number[], required: Set<number>) {
  if (typeof seconds !== "number") {
    // At 1× each caption gets four seconds, including the last. Extra stops
    // requested by the reader or required by a gap always survive sampling.
    const frames = quickPlan(total, CAPTION_SECONDS, events, ends, {
      maxFrames: CAPTION_SECONDS / 4, priority: [...required, ...seconds.priority],
    });
    const indices = new Set(frames.map(frame => frame.index));
    for (const index of required) if (index > 0 && index <= total) indices.add(index);
    return [...indices].sort((a, b) => a - b).map(index => ({
      index, ms: 4000, captioned: true, pause: seconds.gaps.has(index),
    }));
  }
  // Don't stretch a handful of changes into minutes of still images.
  const budget = Math.min(seconds, total * 1.2);
  const frames = quickPlan(total, budget, events, ends);
  // A checkpoint after a gap or an explicit pause must never be sampled away.
  const chosen = new Map(frames.map(f => [f.index, f.ms]));
  for (const index of required) if (index > 0 && index <= total && !chosen.has(index)) chosen.set(index, 200);
  const sorted = [...chosen].sort(([a], [b]) => a - b);
  const sum = sorted.reduce((s, [, ms]) => s + ms, 0);
  let elapsed = 0;
  return sorted.map(([index, ms]) => {
    const start = elapsed;
    elapsed += budget * 1000 * ms / sum;
    return { index, ms: elapsed - start };
  });
}

// Additional reading time only in smart mode. Single keystrokes keep their
// existing cadence. An explicit switch to steady or brief bypasses the hold.
export function readingBeat(size: number, revision: boolean, speed: number) {
  if (!revision && size < 12) return 0;
  return Math.min(2800, Math.max(revision ? 1100 : 0, 360 + Math.min(size, 180) * 11) * 2 / speed);
}
