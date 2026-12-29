import { useEffect, useRef } from "react";
import type { Speed } from "./model";

type Plan = readonly { index: number; ms: number; captioned?: boolean; pause?: boolean }[];

// Use actual change indices. Compensation for render time keeps the planned
// duration stable. Pausing, or hiding the tab, discards the deadline so time away
// is never replayed: a background tab throttles timers and the backlog would rush by.
export function useQuickClock(plan: Plan | null, n: number, speed: Speed, playing: boolean,
  marks: ReadonlySet<number> | null, stops: ReadonlySet<number> | null,
  go: (to: number) => void, stop: (playing: false) => void, mark: (index: number) => void) {
  const clock = useRef<{ index: number; due: number; speed: Speed; plan: Plan } | null>(null);
  useEffect(() => {
    if (!playing || !plan) { clock.current = null; return; }
    // A manual seek may land between sampled frames. Give that caption a full reading interval too.
    const current = plan.find(frame => frame.index === n) ?? (plan[0]?.captioned ? plan[0] : undefined);
    const upcoming = plan.find(frame => frame.index > n);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wait = () => {
      const last = clock.current;
      const now = performance.now();
      // Never rush a caption because the previous sheet took longer to draw.
      const start = !current?.captioned && last?.index === n && last.speed === speed && last.plan === plan ? last.due : now;
      const interval = (current?.ms ?? 180) / speed;
      const due = start + interval;
      // Fractional start times can make due - now slightly short. Timers truncate milliseconds.
      const delay = current?.captioned ? Math.ceil(interval) : due - now;
      timer = setTimeout(() => {
        if (!upcoming) { stop(false); return; }
        const to = upcoming.index;
        clock.current = { index: to, due, speed, plan };
        go(to);
        if (marks?.has(to)) { mark(to); stop(false); }
        else if (upcoming.pause || stops?.has(to)) stop(false);
      }, Math.max(16, delay));
    };
    // Hidden: hold the step. Visible again: the shown step gets its whole time.
    const sync = () => {
      clearTimeout(timer);
      if (document.hidden) clock.current = null;
      else wait();
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", sync); };
  }, [plan, n, speed, playing, marks, stops, go, stop, mark]);
  return clock;
}
