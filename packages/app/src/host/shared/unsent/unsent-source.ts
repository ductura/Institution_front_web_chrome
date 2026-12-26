import { createContext, useContext, useEffect, useRef } from "react";
import type { UnsentSource } from "./unsent-text";

export const UnsentSources = createContext<Set<UnsentSource> | null>(null);

/** Says which texts this part of the page still holds after their field closed, so they are kept when the session ends. */
export function useUnsentSource(source: UnsentSource): void {
  const sources = useContext(UnsentSources);
  const latest = useRef(source);
  useEffect(() => { latest.current = source; });
  useEffect(() => {
    if (sources === null) return;
    const ask: UnsentSource = (text) => latest.current(text);
    sources.add(ask);
    return () => { sources.delete(ask); };
  }, [sources]);
}
