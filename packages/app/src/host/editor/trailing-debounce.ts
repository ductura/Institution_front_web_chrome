/**
 * Runs `work` at once on the first call, then at most once per `ms` window: calls that arrive inside a window
 * are folded into one run at its end, so after a pause the last state is always read (PERF-4). Used by the
 * editor listeners that walk the whole document, which would otherwise run inside every keystroke.
 */
export const COUNT_DEBOUNCE_MS = 250;

export type TrailingRun = { readonly run: () => void; readonly cancel: () => void };

export function trailingDebounce(work: () => void, ms: number = COUNT_DEBOUNCE_MS): TrailingRun {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pending = false;
  const settle = () => {
    timer = null;
    if (!pending) return;
    pending = false;
    work();
  };
  return {
    run() {
      if (timer !== null) { pending = true; return; }
      work();
      timer = setTimeout(settle, ms);
    },
    cancel() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      pending = false;
    },
  };
}
