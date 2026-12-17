import { useEffect, useState } from "react";

// Play only revisions returned by the server, waiting for each read to finish.
// Two seconds is the viewing interval, not a reconstruction of editing time.
export function useRevisionPlayback<T extends number | string>(revisions: readonly T[], current: T | null,
  state: "ready" | "loading" | "error", pick: (revision: T) => void) {
  const [playing, setPlaying] = useState(false);
  const index = current === null ? -1 : revisions.indexOf(current);
  const next = index < 0 ? undefined : revisions[index + 1];
  useEffect(() => {
    if (!playing) return;
    if (state === "error" || next === undefined || document.hidden) { setPlaying(false); return; }
    const pause = () => setPlaying(false);
    const hide = () => { if (document.hidden) pause(); };
    window.addEventListener("pagehide", pause);
    document.addEventListener("visibilitychange", hide);
    const timer = state === "ready" ? window.setTimeout(() => pick(next), 2000) : undefined;
    return () => {
      window.removeEventListener("pagehide", pause);
      document.removeEventListener("visibilitychange", hide);
      window.clearTimeout(timer);
    };
  }, [playing, state, next, pick]);
  const toggle = () => {
    if (!playing && (document.hidden || revisions.length < 2)) return;
    if (!playing && next === undefined) pick(revisions[0]!);
    setPlaying(!playing);
  };
  return { playing, toggle, pause: () => setPlaying(false) };
}
