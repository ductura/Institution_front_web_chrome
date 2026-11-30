"use client";

// WEB-429-PREDAJA (review #1334): the stop for a 429's wait is tied to the session this page is read
// under now (profile.me.get's tag), not to whatever this browser recorded last. Without a recorded mark
// nothing was watched, so a sign-out elsewhere never ended the wait, and the old request could go out
// under the next person's cookie. Until the page's mark is known a 429 is not waited at all.
import { useEffect, useRef, type RefObject } from "react";

import { createApi } from "../../../../../../../src/client/api";
import { watchSessionEnd, type SessionWatch } from "../../../../../../../src/client/session-end";
import { browserMarkStore, currentSession, type MarkStore, type SessionMark } from "../../../../../../../src/client/session-marks";

const NONE = { params: undefined, query: undefined, body: undefined } as const;

/** The mark of the session this page is read under, or null when the server does not give one. */
export type PageMarkRead = () => Promise<SessionMark | null>;

/**
 * profile.me.get's tag, at this read; the recorded time when this browser recorded the same tag,
 * so the order against other pages stays the server's. Never throws.
 */
export async function readPageMark(
  call: ReturnType<typeof createApi> = createApi(),
  store: MarkStore | null = browserMarkStore(),
  now: () => number = Date.now,
): Promise<SessionMark | null> {
  const at = now();
  try {
    const me = await call("profile.me.get", NONE);
    if (!me.ok) return null;
    const tag = me.body.sessionTag;
    const recorded = currentSession(store);
    return recorded?.tag === tag ? recorded : { tag, at };
  } catch {
    return null;
  }
}

/** What step 4 hands submitWork for the wait after a 429. */
export type RetryHalt = {
  readonly signal: AbortSignal;
  readonly current: () => boolean;
  readonly sameSession: () => Promise<boolean>;
};

/**
 * The stop of a 429's wait: null until the page's own mark is read (a 429 then stays `nepoznato`),
 * then a watch of that session in this browser, and before each repeated request the server asked
 * again whether it is still that session. Leaving the step ends it.
 */
export function useRetryHalt(
  read: PageMarkRead = readPageMark,
  watch: typeof watchSessionEnd = watchSessionEnd,
): RefObject<RetryHalt | null> {
  const halt = useRef<RetryHalt | null>(null);
  useEffect(() => {
    let live = true;
    let watching: SessionWatch | null = null;
    const stop = new AbortController();
    void read().then((mark) => {
      if (!live || mark === null) return;
      const own = watch(mark, () => stop.abort());
      watching = own;
      halt.current = {
        signal: stop.signal,
        current: () => !own.ended(),
        sameSession: async () => {
          if (own.ended()) return false;
          const now = await read();
          return now !== null && now.tag === mark.tag && !own.ended();
        },
      };
    }, () => undefined);
    return () => {
      live = false;
      stop.abort();
      watching?.close();
      halt.current = null;
    };
  }, [read, watch]);
  return halt;
}
