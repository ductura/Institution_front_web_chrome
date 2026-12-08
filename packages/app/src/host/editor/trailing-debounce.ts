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
  const cancel = () => {
    if (timer !== null) { clearTimeout(timer); timer = null; }
    if (frame !== null) { cancelAnimationFrame(frame); frame = null; }
  };
  const settle = () => { timer = null; work(); };
  return {
    run() {
      const at = Date.now();
      const typing = at - last < ms;
      last = at;
      cancel();
      if (typing) { timer = setTimeout(settle, ms); return; }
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
