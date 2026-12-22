import { quickPlan } from "./quick-plan";

export function schedule(total: number, seconds: number, events: { index: number; weight: number }[],
  ends: number[], required: Set<number>) {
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
