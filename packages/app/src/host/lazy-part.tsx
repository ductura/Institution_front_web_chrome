"use client";

import { Suspense, lazy, useState, type ComponentType, type ReactNode } from "react";

import { Button, Dialog } from "@ductura/ui";
import { toolNotLoaded } from "./editor/toolbar/lazy-tool";

const pending = new Set<() => Promise<unknown>>();

/** Loads every part declared so far, so that it renders at once. Tests call it before they render. */
export async function preloadLazyParts() {
  while (pending.size) {
    const loads = [...pending];
    pending.clear();
    await Promise.all(loads.map((load) => load()));
  }
}

export function deferred<P extends object>(load: () => Promise<ComponentType<P>>, failed: ComponentType<P>, fallback: ReactNode = null) {
  let ready: ComponentType<P> | undefined;
  const take = (): Promise<{ default: ComponentType<P> }> =>
    load().then(
      (loaded) => ({ default: (ready = loaded) }),
      () => {
        // The next mount asks for the code again; this one says that it did not arrive.
        Part = lazy(take);
        return { default: failed };
      },
    );
  pending.add(take);
  let Part = lazy(take);
  return function Deferred(props: P) {
    // Chosen once for each mount, so that the part is never remounted when its code arrives.
    const [Shown] = useState<ComponentType<P>>(() => ready ?? (Part as unknown as ComponentType<P>));
    return (
      <Suspense fallback={fallback}>
        <Shown {...(props as P & { key?: never })} />
      </Suspense>
    );
  };
}

/** A dialog loaded when it is first opened; a failure to load is said in a dialog that closes like it would have. */
export function lazyDialog<P extends { onClose: () => void }>(load: () => Promise<ComponentType<P>>) {
  return deferred<P>(load, ({ onClose }: P) => (
    <Dialog open title={toolNotLoaded} onClose={onClose} actions={<Button tone="secondary" onClick={onClose}>Zatvori</Button>}>
      {null}
    </Dialog>
  ));
}

/** A part of an already open dialog or section, loaded when first shown; a failure to load is said in its place. */
export function lazyPart<P extends object>(load: () => Promise<ComponentType<P>>, fallback?: ReactNode) {
  return deferred<P>(load, () => <p role="alert">{toolNotLoaded}</p>, fallback);
}
