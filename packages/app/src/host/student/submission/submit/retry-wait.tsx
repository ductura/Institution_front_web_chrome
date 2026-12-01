"use client";

// WEB-429-PREDAJA: while the server asks the submission to wait (429, Retry-After), step 4 says so and counts
// down to the next request. A status, never "predano": the outcome comes only with the server's answer.
import { useCallback, useEffect, useRef, useState } from "react";

import type { RetryWait } from "../../../../../../../src/client/submission";
import { submitText as t } from "./messages.hr";
import { fill } from "./model";
import outcome from "./Outcome.module.css";

/** Whole seconds left until `retryAt`, at least 1 while the wait lasts. */
export function secondsLeft(retryAt: number, now: number): number {
  return Math.max(1, Math.ceil((retryAt - now) / 1000));
}

/** The wait of the submission on its way, ticking once a second; `onWait` goes to submitWork. */
export function useRetryWait(now: () => number = Date.now): { readonly onWait: (wait: RetryWait | null) => void; readonly seconds: number | null } {
  const [wait, setWait] = useState<RetryWait | null>(null);
  const [, tick] = useState(0);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => {
    if (wait === null) return;
    const timer = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, [wait]);
  const onWait = useCallback((next: RetryWait | null) => { if (live.current) setWait(next); }, []);
  return { onWait, seconds: wait === null ? null : secondsLeft(wait.retryAt, now()) };
}

/** The line in place of "Predaja u tijeku…": the reason once (status), the seconds as a timer that is not read aloud each second. */
export function RetryWaitText({ seconds }: { readonly seconds: number }) {
  return <>{t.retryWait.reason}{" "}<span role="timer" className={outcome.count}>{fill(t.retryWait.next, { n: seconds })}</span></>;
}
