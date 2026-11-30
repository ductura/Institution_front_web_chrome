// F4-PM2-R15: how the Draft panel's writes of one work are ordered. Each write reads the plan the server holds,
// merges this view's changes over it and puts the result, so two of them must never overlap: the later PUT would
// carry only its own view and undo the other's saved change. Inside one tab a queue orders them (the dialog is
// unmounted on close, its PUT is not); across the tabs of this browser the same sequence runs under a Web Lock named
// after the work, so a second tab reads only after the first tab's PUT ended. work.plan.put has no revision
// precondition, so writers on another device are not coordinated here (see the PR, "Otvoreno").
type Locks = { readonly request: (name: string, task: () => Promise<unknown>) => Promise<unknown> };

function browserLocks(): Locks | null {
  try {
    const locks = typeof navigator === "undefined" ? undefined : (navigator as { locks?: Locks }).locks;
    return locks && typeof locks.request === "function" ? locks : null;
  } catch {
    return null;
  }
}

export const planLockName = (documentId: string) => `ductura.draft-plan.${documentId}`;

export type WriteQueue = {
  /** Runs `task` after every earlier write of this work here and, where the browser has Web Locks, in every other tab. */
  readonly run: <T>(documentId: string, task: () => Promise<T>) => Promise<T>;
  /** Settles once the writes of this work queued here so far have ended. */
  readonly settled: (documentId: string) => Promise<unknown>;
};

/** One queue per JavaScript context (a tab); `locks` is the browser's, tests give their own. */
export function createWriteQueue(locks: () => Locks | null = browserLocks): WriteQueue {
  const inflight = new Map<string, Promise<unknown>>();
  return {
    run<T>(documentId: string, task: () => Promise<T>): Promise<T> {
      const lock = locks();
      const locked = lock ? () => lock.request(planLockName(documentId), task) as Promise<T> : task;
      const run = (inflight.get(documentId) ?? Promise.resolve()).then(locked, locked);
      inflight.set(documentId, run);
      const clear = () => { if (inflight.get(documentId) === run) inflight.delete(documentId); };
      run.then(clear, clear);
      return run;
    },
    settled: (documentId) => (inflight.get(documentId) ?? Promise.resolve()).catch(() => undefined),
  };
}

export const tabWrites = createWriteQueue();
