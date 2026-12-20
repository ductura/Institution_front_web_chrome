"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

import { EMPTY_PERSONAL, personalStore, type PersonalStore } from "../settings/personal/store";
import { START_PAGE_KEY } from "./start-page";

const serverSnapshot = () => EMPTY_PERSONAL;
export const START_WAIT_MS = 1500;

/**
 * POST-WEB-ZADANI-PRIKAZI-IZGLED: the saved page after sign-in, and whether the personal settings have answered.
 * `settled` turns true once the read ends in any way (kept, signed out, unavailable or failed), so the entry never
 * waits for a server that does not answer; until then the shell holds the plain entry instead of flashing the home.
 */
export function useStartPage(active: boolean, store: PersonalStore = personalStore()): { readonly settled: boolean; readonly value: unknown } {
  const state = useSyncExternalStore(store.subscribe, store.snapshot, serverSnapshot);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!active) return;
    let live = true;
    const done = () => {
      if (live) setSettled(true);
    };
    // A read that hangs (no answer, no error) holds the entry no longer than this; the home follows.
    const limit = setTimeout(done, START_WAIT_MS);
    void store.load().catch(() => undefined).finally(done);
    return () => {
      live = false;
      clearTimeout(limit);
    };
  }, [active, store]);
  return { settled, value: state.values.get(START_PAGE_KEY)?.value };
}
