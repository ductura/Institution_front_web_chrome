"use client";

// A section's value, read again in place after a write. When that read fails, the last value and the write's
// message stay on screen with a note that the view is old; remounting the section would lose the message.
import { useState } from "react";

import { Button, Notice } from "@ductura/ui";

import { actionsHr } from "../shared/actions/messages.hr";
import type { SectionRead } from "./model";

export interface SectionValue<T> {
  readonly value: T;
  readonly set: (value: T) => void;
  readonly stale: boolean;
  readonly reading: boolean;
  /** Reads again in place and gives the new value, or null when the last one stayed. */
  readonly refresh: () => Promise<T | null>;
}

export function useSectionValue<T>(first: T, read: () => Promise<SectionRead<T>>, reload: () => void): SectionValue<T> {
  const [value, setValue] = useState(first);
  const [stale, setStale] = useState(false);
  const [reading, setReading] = useState(false);
  const refresh = async (): Promise<T | null> => {
    setReading(true);
    const next = await read().catch((): SectionRead<T> => ({ kind: "unavailable" }));
    setReading(false);
    if (next.kind === "ready") {
      setValue(next.value);
      setStale(false);
      return next.value;
    }
    // Only an unread section is old. One that is gone belongs to the frame, which hides it.
    if (next.kind === "unavailable") setStale(true); else reload();
    return null;
  };
  return { value, set: (next) => { setValue(next); setStale(false); }, stale, reading, refresh };
}

export function StaleNote({ section }: { readonly section: Pick<SectionValue<unknown>, "stale" | "reading" | "refresh"> }) {
  if (!section.stale) return null;
  return (
    <Notice tone="warn">
      <p>{actionsHr.stale}</p>
      <Button tone="quiet" busy={section.reading} onClick={() => void section.refresh()}>{actionsHr.reload}</Button>
    </Notice>
  );
}
