/** Speeds of the player: 1×, 5×, 10× and 20×. */
export const TIMELINE_SPEEDS = [1, 5, 10, 20] as const;
export type TimelineSpeed = (typeof TIMELINE_SPEEDS)[number];

/** Milliseconds between two changes in the "change by change" mode (900 / speed). */
export const stepDelayMs = (speed: number): number => 900 / speed;

/** A pause longer than this is shortened to `PAUSE_SHOWN_MS`. */
export const PAUSE_ABOVE_MS = 5000;
export const PAUSE_SHOWN_MS = 1000;
const MIN_DELAY_MS = 30;

/**
 * Times (ms) the record carries for each change, in order. Valid only when there is one finite time per change and none goes back;
 * anything else gives `null`, so the real-time mode is not offered and no time is made up.
 */
export function usableTimes(times: readonly number[] | undefined, total: number): readonly number[] | null {
  if (times === undefined || times.length !== total || total === 0) return null;
  for (let i = 0; i < times.length; i += 1) {
    const at = times[i]!;
    if (!Number.isFinite(at) || (i > 0 && at < times[i - 1]!)) return null;
  }
  return times;
}

/** The wait before change `current + 1` in real time: the recorded gap divided by the speed; a long pause is shortened. */
export function realTimeStep(times: readonly number[], current: number, speed: number): { delay: number; pauseMinutes: number | null } {
  const gap = current <= 0 ? 0 : Math.max(0, times[current]! - times[current - 1]!);
  if (gap > PAUSE_ABOVE_MS) return { delay: PAUSE_SHOWN_MS / speed, pauseMinutes: Math.max(1, Math.round(gap / 60000)) };
  return { delay: Math.max(MIN_DELAY_MS, gap / speed), pauseMinutes: null };
}
