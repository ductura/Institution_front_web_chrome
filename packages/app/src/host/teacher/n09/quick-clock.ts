import { useEffect, useRef } from "react";
import type { Speed } from "./model";

type Plan = readonly { index: number; ms: number }[];

// Use actual change indices. Compensation for render time keeps the planned
// duration stable. Pausing discards the deadline so time away is never replayed.
export function useQuickClock(plan: Plan | null, n: number, speed: Speed, playing: boolean,
  marks: ReadonlySet<number> | null, stops: ReadonlySet<number> | null,
  go: (to: number) => void, stop: (playing: false) => void, mark: (index: number) => void) {
  const clock = useRef<{ index: number; due: number; speed: Speed; plan: Plan } | null>(null);
  useEffect(() => {
    if (!playing || !plan) { clock.current = null; return; }
    const current = plan.find(frame => frame.index === n);
    const upcoming = plan.find(frame => frame.index > n);
    const last = clock.current;
    const now = performance.now();
    const start = last?.index === n && last.speed === speed && last.plan === plan ? last.due : now;
    const due = start + (current?.ms ?? 180) / speed;
    const timer = setTimeout(() => {
      if (!upcoming) { stop(false); return; }
      const to = upcoming.index;
      clock.current = { index: to, due, speed, plan };
      go(to);
      if (marks?.has(to)) { mark(to); stop(false); }
      else if (stops?.has(to)) stop(false);
    }, Math.max(16, due - now));
    return () => clearTimeout(timer);
  }, [plan, n, speed, playing, marks, stops, go, stop, mark]);
  return clock;
}
