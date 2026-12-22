/**
 * PERF-2: lets the main thread paint and take keys between the steps of an
 * evidence flush (build, replay), so a long flush no longer blocks typing.
 * A pause only waits: it never reads or changes the data being built, so the
 * bytes and hashes are the same with or without it.
 */
export type MainThreadPause = () => Promise<void>;

/** No pause: the flush runs as before. */
export const noPause: MainThreadPause = () => Promise.resolve();

type PauseOptions = {
  /** Work allowed between two pauses; PERF-11B: under the 16 ms of a frame, so a pause holds no long task. */
  budgetMs?: number;
  now?: () => number;
  /** Waits for the next task: microtasks (resolved promises, WebCrypto) do not let a frame through. */
  nextTask?: () => Promise<void>;
  /** True when no one sees the page: a pause there would only slow the flush. */
  skip?: () => boolean;
};

type Scheduler = { yield?: () => Promise<void> };
/** The browser's global `scheduler`, absent in older browsers and in Node. */
declare const scheduler: Scheduler | undefined;

/** `scheduler.yield`, else a MessageChannel task; neither is throttled like a hidden tab's timers. */
export function nextTask(): Promise<void> {
  const tasks = typeof scheduler === "undefined" ? undefined : scheduler;
  if (typeof tasks?.yield === "function") return tasks.yield();
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      channel.port1.close();
      resolve();
    };
    channel.port2.postMessage(null);
  });
}

/** What of the browser's `IdleDeadline` the idle work reads. */
export type IdleDeadlineLike = { readonly didTimeout: boolean; timeRemaining(): number };
/** Runs `work` once in a period the page is idle, at the latest after `timeoutMs`. */
export type IdleScheduler = (work: (deadline: IdleDeadlineLike) => void, timeoutMs: number) => void;

/** PERF-11B: idle work waits at most this long for an idle period, so a busy page still saves. */
export const IDLE_TIMEOUT_MS = 200;

type IdleCallbacks = {
  requestIdleCallback?: (work: (deadline: IdleDeadlineLike) => void, options: { timeout: number }) => number;
};

/** The browser's `requestIdleCallback`; null where there is none (Node, test DOMs, older Safari). */
export function browserIdle(scope: IdleCallbacks = globalThis as IdleCallbacks): IdleScheduler | null {
  const request = scope.requestIdleCallback;
  if (typeof request !== "function") return null;
  return (work, timeoutMs) => void request.call(scope, work, { timeout: timeoutMs });
}

/** What of the page `idleTask` reads: whether it is hidden, and when that changes. */
export type VisiblePage = {
  readonly visibilityState: string;
  addEventListener(type: "visibilitychange", listener: () => void): void;
  removeEventListener(type: "visibilitychange", listener: () => void): void;
};

type IdleTaskOptions = {
  idle?: IdleScheduler | null;
  timeoutMs?: number;
  /** The page, whose hiding ends the wait: a hidden page saves without waiting (pagehide, a closed tab). */
  page?: VisiblePage | undefined;
};

/**
 * PERF-11B: the next idle period, at the latest after `timeoutMs`, or the moment the page is hidden;
 * without idle callbacks the next task (`nextTask`). It only waits.
 */
export function idleTask({ idle = browserIdle(), timeoutMs = IDLE_TIMEOUT_MS, page = globalThis.document }: IdleTaskOptions = {}): Promise<void> {
  if (idle === null) return nextTask();
  return new Promise((resolve) => {
    const done = () => {
      page?.removeEventListener("visibilitychange", hidden);
      resolve();
    };
    const hidden = () => {
      if (page?.visibilityState === "hidden") done();
    };
    page?.addEventListener("visibilitychange", hidden);
    idle(done, timeoutMs);
  });
}

/**
 * A pause that waits only once `budgetMs` of work ran since the last one. PERF-11B: it waits for an idle
 * period (`idleTask`), so evidence work runs in idle callbacks and never between a key and its frame.
 */
export function budgetedPause({
  budgetMs = 10,
  now = () => performance.now(),
  nextTask: wait = () => idleTask(),
  skip = () => false,
}: PauseOptions = {}): MainThreadPause {
  let since = now();
  return async () => {
    if (now() - since < budgetMs) return;
    if (!skip()) await wait();
    since = now();
  };
}
