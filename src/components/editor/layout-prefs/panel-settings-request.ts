// ED-OGL-3b: "Sadržaj i komentari" in Svi alati opens the left panel's own settings dialog, which holds what a chapter's
// row shows (word count, comment count, goal share, progress bar) and how subchapters show. The dialog's owner answers
// while it is on the page, so the entry is open only where it can work.
import { useEffect, useRef, useSyncExternalStore } from "react";

import type { PanelLayout, Side } from "./preferences";

const EVENT = "ductura:panel-settings-request";
const offers = new Map<Side, number>();

/** Asks the settings dialog of `side` to open; false when nothing answered. */
export function requestPanelSettings(side: Side, target: EventTarget = document): boolean {
  return !target.dispatchEvent(new CustomEvent<Side>(EVENT, { detail: side, cancelable: true }));
}

/** True while the settings of `side` are on the page. */
export const panelSettingsOffered = (side: Side): boolean => (offers.get(side) ?? 0) > 0;

/** The dialog owner's side: while mounted, a request for `side` calls `open`. */
export function usePanelSettingsRequest(side: Side, open: () => void): void {
  const latest = useRef(open);
  latest.current = open;
  useEffect(() => {
    const asked = (event: Event) => {
      if ((event as CustomEvent<Side>).detail !== side) return;
      event.preventDefault();
      latest.current();
    };
    document.addEventListener(EVENT, asked);
    offers.set(side, (offers.get(side) ?? 0) + 1);
    return () => {
      document.removeEventListener(EVENT, asked);
      offers.set(side, (offers.get(side) ?? 1) - 1);
    };
  }, [side]);
}

/** ED-POB-69: the left column's way of listing, offered to the one window of view modes while the column's owner is there. */
export type LeftLayoutOffer = { readonly layout: PanelLayout; readonly set: (layout: PanelLayout) => void };
let leftLayout: LeftLayoutOffer | null = null;
const watchers = new Set<() => void>();
const publish = (next: LeftLayoutOffer | null) => { leftLayout = next; watchers.forEach((watch) => watch()); };
const watchLeftLayout = (watch: () => void) => { watchers.add(watch); return () => { watchers.delete(watch); }; };
const readLeftLayout = () => leftLayout;

/** The owner's side; `layout` null withdraws the offer (a phone has its own layout). */
export function useOfferLeftLayout(layout: PanelLayout | null, set: (layout: PanelLayout) => void): void {
  const latest = useRef(set);
  latest.current = set;
  useEffect(() => {
    if (layout === null) return undefined;
    publish({ layout, set: (next) => latest.current(next) });
    return () => publish(null);
  }, [layout]);
}

export const useLeftLayoutOffer = (): LeftLayoutOffer | null => useSyncExternalStore(watchLeftLayout, readLeftLayout, () => null);
