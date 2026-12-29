import { CAPTION_SECONDS, type CaptionReview } from "./captioned";
import { quickPlan } from "./quick-plan";

export const CAPTION_FRAME_SECONDS = 4;

export function schedule(total: number, seconds: number | CaptionReview, events: { index: number; weight: number }[],
  ends: number[], required: Set<number>, review?: CaptionReview | null) {
  // Every submission is played, wherever it stands; what was written after it is still part of the work.
  const submitted = (typeof seconds === "number" ? review : seconds)?.submissions;
  if (submitted) required = new Set([...required, ...submitted]);
  if (typeof seconds !== "number") {
    // At 1× each caption gets four seconds, including the last. Extra stops
    // requested by the reader or required by a gap always survive sampling.
    const frames = quickPlan(total, CAPTION_SECONDS, events, ends, {
      maxFrames: CAPTION_SECONDS / CAPTION_FRAME_SECONDS, priority: [...required, ...seconds.priority],
    });
    const indices = new Set(frames.map(frame => frame.index));
    for (const index of required) if (index > 0 && index <= total) indices.add(index);
    return [...indices].sort((a, b) => a - b).map(index => ({
      index, ms: CAPTION_FRAME_SECONDS * 1000, captioned: true, pause: seconds.gaps.has(index),
    }));
  }
  // Don't stretch a handful of changes into minutes of still images.
  const budget = Math.min(seconds, total * 1.2);
  // A titled moment needs time to be read, so only so many are forced into a length.
  const frames = quickPlan(total, budget, events, ends, review ? {
    maxFrames: Math.max(2, Math.floor(budget * 5)),
    priority: review.priority.slice(0, Math.max(1, Math.floor(seconds * 0.2))),
  } : undefined);
  // A checkpoint after a gap or an explicit pause must never be sampled away.
  const chosen = new Map(frames.map(f => [f.index, f.ms]));
  for (const index of required) if (index > 0 && index <= total && !chosen.has(index)) chosen.set(index, 200);
  const sorted = [...chosen].sort(([a], [b]) => a - b);
  // A titled moment holds up to three seconds; the other changes share what is left of the chosen length.
  const titled = (index: number) => review?.moments.has(index) === true;
  const count = sorted.filter(([index]) => titled(index)).length;
  const length = budget * 1000;
  const hold = count === sorted.length ? length / count : Math.min(3000, length * 0.6 / count);
  const sum = sorted.reduce((s, [index, ms]) => s + (titled(index) ? 0 : ms), 0);
  const rest = length - hold * count;
  let elapsed = 0;
  return sorted.map(([index, ms]) => {
    const start = elapsed;
    elapsed += titled(index) ? hold : rest * ms / sum;
    return { index, ms: elapsed - start };
  });
}

// Additional reading time only in smart mode. Single keystrokes keep their
// existing cadence. An explicit switch to steady or brief bypasses the hold.
export function readingBeat(size: number, revision: boolean, speed: number) {
  if (!revision && size < 12) return 0;
  return Math.min(2800, Math.max(revision ? 1100 : 0, 360 + Math.min(size, 180) * 11) * 2 / speed);
}
