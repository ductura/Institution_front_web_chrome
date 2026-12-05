/** WEB-OP-SESIJE-UZIVO: the page reads again every 15 seconds. */
export const REFRESH_MS = 15_000;

/** The part of `document` the poller needs: whether the tab is hidden, and its change. */
export type Visibility = Pick<Document, "hidden" | "addEventListener" | "removeEventListener">;

export type PollerOptions<R> = {
  readonly read: () => Promise<R>;
  readonly onResult: (result: R) => void;
  /** Whether to keep reading after this result; a refusal (401/403) stops the timer until a manual refresh. */
  readonly keepGoing?: (result: R) => boolean;
  readonly intervalMs?: number;
  readonly visibility?: Visibility;
};

export type Poller = {
  /** Reads at once (when the tab is visible) and then every interval. */
  readonly start: () => void;
  /** Clears the timer and the listener; a read still under way is not shown. */
  readonly stop: () => void;
  /** A read now, the button's; while one is under way it joins that one instead of starting a second. */
  readonly refresh: () => Promise<void>;
};

/**
 * One read at a time: the next timer is set only after a read ends, and the button joins the read under
 * way. A hidden tab clears the timer; showing it again reads at once and sets the timer again.
 */
export function createPoller<R>({ read, onResult, keepGoing = () => true, intervalMs = REFRESH_MS, visibility = document }: PollerOptions<R>): Poller {
  let running = false;
  let halted = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inFlight: Promise<void> | null = null;

  const clear = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };
  const schedule = () => {
    clear();
    if (running && !halted && !visibility.hidden) timer = setTimeout(() => void refresh(), intervalMs);
  };
  const refresh = (): Promise<void> => {
    if (inFlight !== null) return inFlight;
    clear();
    inFlight = read()
      .then((result) => {
        if (!running) return;
        halted = !keepGoing(result);
        onResult(result);
      })
      .finally(() => {
        inFlight = null;
        schedule();
      });
    return inFlight;
  };
  const onVisibility = () => {
    if (!running) return;
    if (visibility.hidden) clear();
    else if (!halted) void refresh();
  };

  return {
    start() {
      if (running) return;
      running = true;
      halted = false;
      visibility.addEventListener("visibilitychange", onVisibility);
      if (!visibility.hidden) void refresh();
    },
    stop() {
      running = false;
      clear();
      visibility.removeEventListener("visibilitychange", onVisibility);
    },
    refresh,
  };
}
