"use client";

// IDE-B6: a part of the editor that is not needed to open the work is fetched when it is first shown.
// A part that does not arrive says so in its place, so that it does not take the open editor down.
import { lazy, type ComponentType } from "react";

export const PART_NOT_LOADED = "Ovaj se dio nije učitao. Osvježite stranicu.";

const NotLoaded = () => <p role="alert">{PART_NOT_LOADED}</p>;

export function lazyPart<P extends object>(load: () => Promise<ComponentType<P>>) {
  return lazy(async (): Promise<{ default: ComponentType<P> }> => {
    try {
      return { default: await load() };
    } catch {
      return { default: NotLoaded };
    }
  });
}
