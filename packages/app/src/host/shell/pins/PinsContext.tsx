"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { MAX_PINS, readPins, togglePin, writePins, type Pin } from "./pins";

export type PinsValue = {
  readonly pins: readonly Pin[];
  readonly isPinned: (href: string) => boolean;
  /** Five are pinned: another place can only be pinned after one is unpinned. */
  readonly full: boolean;
  readonly toggle: (pin: Pin) => void;
};

const PinsContext = createContext<PinsValue | null>(null);

/** The pins of the signed-in person; `storeKey` null (no session) keeps none. */
export function PinsProvider({ storeKey, children }: { storeKey: string | null; children: ReactNode }) {
  const [pins, setPins] = useState<Pin[]>([]);
  useEffect(() => {
    setPins(storeKey === null ? [] : readPins(storeKey));
  }, [storeKey]);
  const toggle = useCallback((pin: Pin) => {
    setPins((now) => {
      const next = togglePin(now, pin);
      if (storeKey !== null) writePins(storeKey, next);
      return next;
    });
  }, [storeKey]);
  const value = useMemo<PinsValue>(() => ({
    pins,
    isPinned: (href) => pins.some((p) => p.href === href),
    full: pins.length >= MAX_PINS,
    toggle,
  }), [pins, toggle]);
  return <PinsContext value={value}>{children}</PinsContext>;
}

/** The pins for the host's own render (the side bar sits inside the provider it reads). */
export function WithPins({ children }: { children: (pins: readonly Pin[]) => ReactNode }) {
  return <>{children(usePins()?.pins ?? [])}</>;
}

/** The pins, or null outside the signed-in host (a page then shows no pin button). */
export function usePins(): PinsValue | null {
  return useContext(PinsContext);
}
