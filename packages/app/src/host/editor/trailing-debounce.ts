/**
 * When an editor listener that walks the whole document runs (PERF-4, PERF-9): never inside the keystroke. A lone call
 * (a button, a paste, the first letter after a pause) runs right after the frame that draws it; calls that follow each
 * other within `ms` (typing) wait until they stop for `ms`, so the last state is always read and nothing walks the
 * document between two letters.
 */
export const COUNT_DEBOUNCE_MS = 250;

export type TrailingRun = { readonly run: () => void; readonly cancel: () => void };

export function trailingDebounce(work: () => void, ms: number = COUNT_DEBOUNCE_MS): TrailingRun {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let frame: number | null = null;
  let last = -Infinity;
  /** Whether `timer` waits for the pause in typing (and moves itself on while the letters keep coming). */
  let pausing = false;
  /** Whether a call came while `timer` waited. */
  let again = false;
  const cancel = () => {
    if (timer !== null) { clearTimeout(timer); timer = null; }
    if (frame !== null) { cancelAnimationFrame(frame); frame = null; }
    pausing = false;
    again = false;
  };
  const settle = () => { timer = null; pausing = false; again = false; work(); };
  // A letter only notes its time; the waiting timer looks at it when it fires, so typing sets no timer per letter (PERF-11).
  // It waits again only when a call came meanwhile: a clock that stands still or goes back must not keep it waiting.
  const wait = () => {
    const left = Math.min(ms, last + ms - Date.now());
    if (again && left > 0) { again = false; timer = setTimeout(wait, left); return; }
    settle();
  };
  return {
    run() {
      const at = Date.now();
      const typing = at - last < ms;
      last = at;
      if (typing && pausing) { again = true; return; }
      cancel();
      if (typing) { pausing = true; timer = setTimeout(wait, ms); return; }
      // The task after the next frame: the letter is drawn before the walk.
      if (typeof requestAnimationFrame === "function") {
        frame = requestAnimationFrame(() => { frame = null; timer = setTimeout(settle, 0); });
        return;
      }
      timer = setTimeout(settle, 0);
    },
    cancel() { cancel(); last = -Infinity; },
  };
}
