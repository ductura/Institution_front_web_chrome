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
  /** Work allowed between two pauses; under the 50 ms of a long task. */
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

/** A pause that waits for the next task only once `budgetMs` of work ran since the last one. */
export function budgetedPause({
  budgetMs = 25,
  now = () => performance.now(),
  nextTask: wait = nextTask,
  skip = () => false,
}: PauseOptions = {}): MainThreadPause {
  let since = now();
  return async () => {
    if (now() - since < budgetMs) return;
    if (!skip()) await wait();
    since = now();
  };
}
