/**
 * Periodic reads from the browser that cost nothing while nobody looks (OBAV-POLLING-SKRIVENA-WEB).
 *
 * - A hidden tab sends no request: the timer is cleared on `visibilitychange` and nothing is scheduled while hidden.
 * - Coming back to a visible tab reads once at once, then the period starts again from the base.
 * - While answers do not change, the gap grows (x2 per quiet answer, up to `maxMs`); a changed answer
 *   (or a failed read) returns it to `baseMs`.
 */

export type VisiblePollOptions = {
  /** One read. Resolves true when the answer differs from the last one, false when it is the same. A throw counts as a change. */
  read: () => Promise<boolean> | boolean;
  /** Gap after a changed answer. */
  baseMs: number;
  /** Longest gap while nothing changes. */
  maxMs: number;
  /** Called when the tab is hidden, so an answer still on its way can be dropped. */
  onHide?: () => void;
};

export type VisiblePoll = {
  /** Reads now (when visible) and restarts the period from the base gap. */
  refresh(): void;
  stop(): void;
};

/** The gap after `quiet` unchanged answers in a row: base, 2x, 4x ... never above max. */
export function backoffGap(baseMs: number, maxMs: number, quiet: number): number {
  return Math.min(maxMs, baseMs * 2 ** Math.max(0, quiet));
}

export function visiblePoll(options: VisiblePollOptions): VisiblePoll {
  const { read, baseMs, maxMs, onHide } = options;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let quiet = 0;
  let stopped = false;
  let running = false;
  // A newer start makes an older read's result stale; it does not schedule anything.
  let generation = 0;

  const clear = () => { clearTimeout(timer); timer = undefined; };
  const schedule = () => {
    clear();
    if (stopped || document.hidden) return;
    timer = setTimeout(() => { void tick(); }, backoffGap(baseMs, maxMs, quiet));
  };
  async function tick() {
    clear();
    if (stopped || document.hidden) return;
    if (running) { schedule(); return; }
    running = true;
    const mine = ++generation;
    let changed = true;
    try { changed = await read(); } catch { changed = true; }
    if (mine !== generation) return;
    running = false;
    if (stopped) return;
    quiet = changed ? 0 : quiet + 1;
    schedule();
  }
  function onVisibility() {
    if (document.hidden) {
      clear();
      generation++;
      running = false;
      onHide?.();
      return;
    }
    quiet = 0;
    void tick();
  }

  document.addEventListener("visibilitychange", onVisibility);
  schedule();
  return {
    refresh() {
      quiet = 0;
      if (document.hidden) return;
      void tick();
    },
    stop() {
      stopped = true;
      clear();
      document.removeEventListener("visibilitychange", onVisibility);
    },
  };
}
