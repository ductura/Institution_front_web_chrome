"use client";

// Runs a screen whose markup and script are copied from an accepted prototype (scripts/js-uzora/README.md).
// The copy is a module of ours, so it loads under the page's policy like any other code and needs no globals.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export type CopiedPlace<Slot extends string> = {
  /** Stands for the prototype's `<html>`: theme, paper and size. */
  readonly page: HTMLElement;
  /** Stands for the prototype's `<body>`; the script draws only in here. */
  readonly root: HTMLElement;
  /** Elements the script puts where our own React parts belong, such as the text of the work. */
  readonly slots: Readonly<Record<Slot, HTMLElement>>;
  /** Aborted when the screen closes. */
  readonly signal: AbortSignal;
};
export type RunningCopy<Data> = { readonly update: (data: Data) => void; readonly destroy: () => void };

/** `start` runs once for each `name`; later data reach the script through `update`. */
export default function CopiedScreen<Data, Slot extends string>({ name, data, start, slots }: {
  readonly name: string;
  readonly data: Data;
  readonly start: (place: CopiedPlace<Slot>, data: Data) => RunningCopy<Data>;
  readonly slots: Readonly<Record<Slot, ReactNode>>;
}) {
  const page = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const running = useRef<{ copy: RunningCopy<Data>; data: Data } | null>(null);
  const [places, setPlaces] = useState<Readonly<Record<Slot, HTMLElement>> | null>(null);
  const now = useRef({ data, start, slots });
  now.current = { data, start, slots };

  useEffect(() => {
    const stop = new AbortController();
    const host = root.current!;
    const made = Object.fromEntries(Object.keys(now.current.slots).map((slot) => [slot, document.createElement("div")])) as Record<Slot, HTMLElement>;
    const first = now.current.data;
    const copy = now.current.start({ page: page.current!, root: host, slots: made, signal: stop.signal }, first);
    running.current = { copy, data: first };
    setPlaces(made);
    return () => {
      stop.abort();
      running.current = null;
      copy.destroy();
      host.replaceChildren();
    };
  }, [name]);

  useEffect(() => {
    const active = running.current;
    if (!active || active.data === data) return;
    active.data = data;
    active.copy.update(data);
  }, [data]);

  return (
    <>
      <div ref={page} data-predani-rad=""><div ref={root} data-predani-tijelo="" /></div>
      {places && (Object.keys(places) as Slot[]).map((slot) => createPortal(slots[slot], places[slot], slot))}
    </>
  );
}
