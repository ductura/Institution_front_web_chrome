"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { browserPinsStore } from "../../../../../../src/client/device-pins";
import { MAX_PINS, movePin, readPins, togglePin, writePins, type Pin } from "./pins";

export type PinsValue = {
  readonly pins: readonly Pin[];
  readonly isPinned: (href: string) => boolean;
  /** Five are pinned: another place can only be pinned after one is unpinned. */
  readonly replace?: (next: Pin[]) => void;
  readonly full: boolean;
  readonly toggle: (pin: Pin) => void;
  /** The side bar moves a pin (dragged, or Alt and an arrow). */
  readonly move: (from: number, to: number) => void;
  /** The side bar unpins the pin at `index`. */
  readonly remove: (index: number) => void;
};

const PinsContext = createContext<PinsValue | null>(null);

/** The pins of the signed-in person; `storeKey` null (no session) keeps none. */
export function PinsProvider({ storeKey, children }: { storeKey: string | null; children: ReactNode }) {
  const [pins, setPins] = useState<Pin[]>([]);
  useEffect(() => {
    if (storeKey === null) {
      setPins([]);
      return;
    }
    const store = browserPinsStore();
    setPins(readPins(storeKey, store));
    if (!store) return;
    // Read the latest list rather than an older event's snapshot. Never echo the change.
    const sync = (event: StorageEvent) => {
      if (event.storageArea === store && (event.key === storeKey || event.key === null)) {
        setPins(readPins(storeKey, store));
      }
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [storeKey]);
  const change = useCallback((how: (now: Pin[]) => Pin[]) => {
    if (storeKey === null) return;
    setPins((now) => {
      const next = how(now);
      writePins(storeKey, next);
      return next;
    });
  }, [storeKey]);
  const toggle = useCallback((pin: Pin) => change((now) => togglePin(now, pin)), [change]);
  const move = useCallback((from: number, to: number) => change((now) => movePin(now, from, to)), [change]);
  const remove = useCallback((index: number) => change((now) => now.filter((_, at) => at !== index)), [change]);
  const value = useMemo<PinsValue>(() => ({
    pins,
    ...(storeKey !== null && {replace: (next: Pin[]) => change(() => next.slice(0, MAX_PINS))}),
    isPinned: (href) => pins.some((p) => href === p.href),
    full: pins.length >= MAX_PINS,
    toggle,
    move,
    remove,
  }), [pins, toggle, move, remove, storeKey, change]);
  return <PinsContext value={value}>{children}</PinsContext>;
}

const NO_PINS: PinsValue = { pins: [], isPinned: () => false, full: false, toggle: () => {}, move: () => {}, remove: () => {} };

/** The pins for the host's own render (the side bar sits inside the provider it reads). */
export function WithPins({ children }: { children: (pins: PinsValue) => ReactNode }) {
  return <>{children(usePins() ?? NO_PINS)}</>;
}

/** The pins, or null outside the signed-in host (a page then shows no pin button). */
export function usePins(): PinsValue | null {
  return useContext(PinsContext);
}
