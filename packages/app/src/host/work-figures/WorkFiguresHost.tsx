"use client";

// Puts the teacher's figures at the student's disposal without either side importing the other (ARH-G3).
// The views load only when a student opens a window that shows them.
import { lazy, Suspense, type ReactNode } from "react";

import { WorkFigures, type WorkFigureViews } from "../editor/work-figures";

const DraftFigures = lazy(() => import("./WorkFigures").then((m) => ({ default: m.DraftFigures })));
const SubmittedFigures = lazy(() => import("./WorkFigures").then((m) => ({ default: m.SubmittedFigures })));

const views: WorkFigureViews = {
  draft: (work) => <Suspense fallback={null}><DraftFigures {...work} /></Suspense>,
  submitted: (work) => <Suspense fallback={null}><SubmittedFigures {...work} /></Suspense>,
};

export function WorkFiguresHost({ children }: { children: ReactNode }) {
  return <WorkFigures.Provider value={views}>{children}</WorkFigures.Provider>;
}
