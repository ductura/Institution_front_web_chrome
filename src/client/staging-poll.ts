// Only background reads opt in. Never gate writes, sync, or explicit user actions.
const IDLE_MS = 5 * 60_000;
const activity = ["keydown", "pointerdown", "pointermove", "wheel", "touchstart", "input"] as const;

export function stagingHost() {
  return window.location.hostname === "ductura-staging.vercel.app";
}

// The caller keeps its initial read and existing visibility handling outside staging.
export function backgroundPoll(read: () => void, period: number, pause?: (event?: Event) => void) {
  return resettableBackgroundPoll(read, period, pause).stop;
}

// An out-of-cycle read can start a new period without extending the idle
// deadline or waking a paused poll.
export function resettableBackgroundPoll(read: () => void, period: number, pause?: (event?: Event) => void) {
  if (!stagingHost()) {
    let interval: ReturnType<typeof setInterval> | undefined = setInterval(read, period);
    return {
      reset() {
        if (interval === undefined) return;
        clearInterval(interval);
        interval = setInterval(read, period);
      },
      stop() {
        clearInterval(interval);
        interval = undefined;
      },
    };
  }
  let timer: number | undefined;
  let last = performance.now();
  function stop() {
    window.clearTimeout(timer);
    timer = undefined;
  }
  function schedule() {
    timer = window.setTimeout(tick, Math.min(period, Math.max(0, last + IDLE_MS - performance.now())));
  }
  function tick() {
    stop();
    if (document.hidden || performance.now() - last >= IDLE_MS) {
      pause?.();
      return;
    }
    schedule();
    read();
  }
  function resume(event?: Event) {
    if (document.hidden) return;
    const now = performance.now();
    // Input can be dispatched before an overdue idle timer. Drop stale
    // data and any old in-flight read before requesting a fresh snapshot.
    if (timer !== undefined && now - last >= IDLE_MS) {
      stop();
      pause?.(event);
    }
    last = now;
    if (timer === undefined) tick();
  }
  function visibility() {
    if (document.hidden) {
      stop();
      pause?.();
    } else resume();
  }
  if (!document.hidden) schedule();
  document.addEventListener("visibilitychange", visibility);
  for (const event of activity) document.addEventListener(event, resume, { capture: true, passive: true });
  return {
    reset() {
      if (timer === undefined) return;
      stop();
      schedule();
    },
    stop: () => {
      stop();
      document.removeEventListener("visibilitychange", visibility);
      for (const event of activity) document.removeEventListener(event, resume, true);
    },
  };
}
