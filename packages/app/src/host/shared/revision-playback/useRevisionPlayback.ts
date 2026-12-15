import { useEffect, useState } from "react";

// Play only revisions returned by the server, waiting for each read to finish.
// Two seconds is the viewing interval, not a reconstruction of editing time.
export function useRevisionPlayback(revisions: readonly number[], current: number,
  state: "ready" | "loading" | "error", pick: (revision: number) => void) {
  const [playing, setPlaying] = useState(false);
  const next = revisions[revisions.indexOf(current) + 1];
  useEffect(() => {
    if (!playing) return;
    if (state === "error" || next === undefined || document.hidden) { setPlaying(false); return; }
    const hide = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener("visibilitychange", hide);
    const timer = state === "ready" ? window.setTimeout(() => pick(next), 2000) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.clearTimeout(timer);
    };
  }, [playing, state, next, pick]);
  const toggle = () => {
    if (!playing && next === undefined && revisions.length > 1) pick(revisions[0]!);
    setPlaying(!playing);
  };
  return { playing, toggle, pause: () => setPlaying(false) };
}
