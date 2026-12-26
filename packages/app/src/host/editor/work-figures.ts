"use client";

import { createContext, useContext, type ReactNode } from "react";

/**
 * RIT-1 (D-334, PRODUCT §5 rule 5): the figures the teacher sees about a work, for its student. The app's frame
 * (host/work-figures) knows both sides and gives the views here; student code only places them.
 */
export type WorkFigureViews = {
  /** While the work is written: the window "Što se bilježi". */
  readonly draft: (work: { readonly documentId: string; readonly assignmentId: string | null; readonly replayHref: string | null }) => ReactNode;
  /** On the submitted work: the window "Uz predaju". */
  readonly submitted: (work: { readonly documentId: string; readonly assignmentId: string; readonly submittedAt: string; readonly replayHref: string }) => ReactNode;
};

export const WorkFigures = createContext<WorkFigureViews | null>(null);

export function useWorkFigures(): WorkFigureViews | null {
  return useContext(WorkFigures);
}
