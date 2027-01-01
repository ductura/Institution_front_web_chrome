/**
 * When the sheet writes what was typed to the device. A pause of `DEBOUNCE_MS` writes it; typing with no
 * such pause is written at the latest after `maxWait`, so a crash never loses more than that stretch.
 */
export const DEBOUNCE_MS = 400;
const MAX_WAIT_MS = 2_000;
/** However large the work, typed text does not wait longer than this. */
const MAX_WAIT_CEILING_MS = 10_000;
/** A slow write stretches the wait, so that writing takes at most about a fifth of the time spent typing. */
const WAIT_PER_WRITE_MS = 5;

export function maxWait(lastWriteMs: number): number {
  return Math.min(MAX_WAIT_CEILING_MS, Math.max(MAX_WAIT_MS, lastWriteMs * WAIT_PER_WRITE_MS));
}

/** How long to wait after a change, when the oldest unwritten one was made `waited` ms ago. */
export function saveDelay(waited: number, lastWriteMs: number): number {
  return Math.max(0, Math.min(DEBOUNCE_MS, maxWait(lastWriteMs) - waited));
}
