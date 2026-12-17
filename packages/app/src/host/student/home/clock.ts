"use client";

import { useEffect, useState } from "react";

const CLOCK_REFRESH_MS = 30_000;

/** The current time for the student's home pages, refreshed while the tab is open and when it is shown again. */
export function useHomeClock(): number | null {
  // Leave the date unset during server rendering and the first browser render.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const refreshVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    refresh();
    const timer = window.setInterval(refreshVisible, CLOCK_REFRESH_MS);
    document.addEventListener("visibilitychange", refreshVisible);
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshVisible);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);
  return now;
}
