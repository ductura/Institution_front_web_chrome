// FAK-3: the student's choice of rules changes the page, the title page and the citation style. Whoever read them for
// the open work reads again after a saved choice; the text of the work is never touched.
import { useSyncExternalStore } from "react";

let version = 0;
const listeners = new Set<() => void>();

export function rulesChanged(): void {
  version += 1;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

/** Grows by one with every saved choice; a read keeps it among its dependencies. */
export const useRulesVersion = (): number => useSyncExternalStore(subscribe, () => version, () => 0);
