// F4-PM2-R15 (D-118): the session a queued plan write belongs to, watched by the write itself. The queue outlives the
// panel (the dialog unmounts on close, its write does not), so a panel's own sign-out tracking cannot stop it: a
// student who closes the dialog while a write waits in the queue or for its read, then signs out in another tab,
// would otherwise get a PUT sent after the sign-out, or the old plan kept again under the next session. Each write
// opens one of these when its turn comes: the call on its way is aborted the moment the session is heard to end
// (another tab's sign-out on the channel, another person's sign-in in storage, a page restored from the cache), and
// `alive` is checked again before each step (read, PUT, keeping the plan), so an end heard late still stops it.
import { SESSION_END_CHANNEL, type SessionMark } from "@/client/session-marks";
import { watchSessionEnd, type SessionEndEnv } from "@/client/session-end";

import { markStore, ownerIsCurrent } from "./unsaved-plans";

export type WriteSession = {
  readonly owner: SessionMark | null;
  /** Aborted once the session ended or `also` aborted; the plan calls of this write carry it. */
  readonly signal: AbortSignal;
  /** Whether this write may still go on: its session is the browser's live one and nothing stopped it. */
  readonly alive: () => boolean;
  readonly close: () => void;
};

function browserEnv(): SessionEndEnv {
  return {
    store: markStore(),
    target: typeof window === "undefined" ? null : globalThis.window,
    openChannel: typeof BroadcastChannel === "undefined" ? null : () => new BroadcastChannel(SESSION_END_CHANNEL),
  };
}

/** `also`: the panel's own stop (its session ended while it was open). */
export function openWriteSession(owner: SessionMark | null, also?: AbortSignal, env: SessionEndEnv = browserEnv()): WriteSession {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (also?.aborted) abort();
  also?.addEventListener("abort", abort, { once: true });
  // Without a mark only the record is compared (`alive`): a sign-in after the write started makes it stale.
  const watch = watchSessionEnd(owner, abort, env);
  // Any change of the record may be the end of a session without a mark; it is checked on the spot.
  const recheck = () => { if (!ownerIsCurrent(owner)) abort(); };
  env.target?.addEventListener("storage", recheck);
  const alive = () => {
    if (!controller.signal.aborted && (watch.ended() || !ownerIsCurrent(owner))) abort();
    return !controller.signal.aborted;
  };
  return {
    owner,
    signal: controller.signal,
    alive,
    close: () => {
      watch.close();
      env.target?.removeEventListener("storage", recheck);
      also?.removeEventListener("abort", abort);
    },
  };
}
