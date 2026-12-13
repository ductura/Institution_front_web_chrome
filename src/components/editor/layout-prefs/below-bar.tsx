"use client";

// ED-TRAKA-GORE: with the student's tools in the top bar, the bar is one row that may scroll sideways, so it clips
// anything that opens under the tools. The find row, the table's cell bar, the first-steps notice and the export
// status go to a row of their own under the whole header instead; without the merged bar they stay where they are.
import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";

export const BelowBarTarget = createContext<HTMLElement | null>(null);

export function BelowBar({ children }: { children: ReactNode }) {
  const target = useContext(BelowBarTarget);
  return target ? createPortal(children, target) : <>{children}</>;
}
