"use client";

import { useEffect, useRef } from "react";

/** What came of an action. `bad` says it did not go through, or that nobody confirmed it did. */
export type Said = { readonly text: string; readonly bad?: boolean };

/**
 * The outcome of an action, next to where it was done. It takes the focus each time something new is said, because
 * the control that was used may be gone by then. Render it outside the states of the read, so that a failed reread
 * cannot take it away.
 */
export function Outcome({ said, className }: { said: Said | null; className?: string }) {
  const line = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (said !== null) line.current?.focus(); }, [said]);
  if (said === null) return null;
  return <p ref={line} tabIndex={-1} role={said.bad === true ? "alert" : "status"} className={className}>{said.text}</p>;
}
