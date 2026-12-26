"use client";

import { lazy, Suspense } from "react";
import type { SubmissionCompareDialogProps } from "./SubmissionCompareDialog";

// IDE-B1: all three entry points share this boundary, so none pulls in the comparison while typing.
const Dialog = lazy(() => import("./SubmissionCompareDialog").then((m) => ({ default: m.SubmissionCompareDialog })));

export function SubmissionCompareDialog(props: SubmissionCompareDialogProps) {
  return <Suspense fallback={null}><Dialog {...props} /></Suspense>;
}
