"use client";

import { createContext, useEffect, useState } from "react";

/**
 * PERF-4: a value that follows `value` once it has stopped changing for `delayMs` (trailing debounce). The first value is
 * taken at once. The analyses of the right panel walk the whole work, so they read this instead of the live document and
 * run once per pause, not once per keystroke.
 */
export function useSettledValue<T>(value: T, delayMs: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (Object.is(settled, value)) return;
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
    // `settled` is only compared, never a reason to start a new wait.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, delayMs]);
  return settled;
}

/** How long the work must rest before a view that nobody looks at reads it again. */
export const HIDDEN_VIEW_DELAY_MS = 3000;

/** False while the card of the group is folded away (Pregled hides "Upute" but keeps it mounted); true without a provider. */
export const ViewShownContext = createContext(true);
