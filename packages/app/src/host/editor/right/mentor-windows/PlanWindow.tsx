"use client";

// The sample's plan() window (review.js): "Plan dorade" with the agreement box and the chosen tasks. The tasks themselves and
// their editing live in the Work tab's shared plan, so the window shows the count of the comments to answer and opens it.
import { Dialog } from "@ductura/ui";

import { OglEmpty, OglEntry, OglInfoBox, OglScope } from "@/components/editor/ogl-dialog/parts";

import { mentorWindowsHr } from "./messages.hr";

export function PlanWindow({ open, onClose, openCount, solvedCount, onOpenWork }: {
  open: boolean; onClose: () => void; openCount: number; solvedCount: number; onOpenWork: () => void;
}) {
  const w = mentorWindowsHr.plan;
  const total = openCount + solvedCount;
  return (
    <Dialog open={open} sheet title={w.title} onClose={onClose}>
      <OglScope />
      <OglInfoBox title={w.agreement}>{total > 0 ? w.progress(solvedCount, total) : null}</OglInfoBox>
      {total === 0 && <OglEmpty>{w.none}</OglEmpty>}
      <OglEntry icon="ListChecks" title={w.openWork} small={w.openWorkHint} onClick={() => { onClose(); onOpenWork(); }} />
    </Dialog>
  );
}
