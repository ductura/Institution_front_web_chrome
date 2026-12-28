"use client";

// WEB-NF6-ETAPE (NF-6 MK-5, MK-6): one work of a mentorship on N-16 in one view: its stages with state, due
// date, description and the mentor's note (the shared "Etape" card, WEB-1520: odobri, zatraži doradu s rokom,
// uredi rokove), the plan writes beside it, and what was agreed at the latest consultation.
// F4-MEN-R02: the messages beside the work (work.messages.get/post), the shared card from the student's side
// with the mentor as the teacher sender.
import { useCallback, useState } from "react";

import { WorkMessages } from "../../../../../../src/components/editor/mentor/messages/WorkMessages";
import { StagesCard } from "../../../../../../src/components/editor/mentor/milestones/StagesCard";
import { mentorPlanText as t } from "./messages.hr";
import { AgreedCard, type RecordsRead } from "./AgreedCard";
import { PlanActions } from "./PlanActions";
import type { PlanCall } from "./plan-actions";

export function WorkPlan({ documentId, name, title, base, current, onSignedOut, plan, records }: {
  documentId: string; name: string; title: string; base: string;
  /** Whether the session this page was opened under still lasts. */
  current: () => boolean; onSignedOut: () => void;
  plan?: () => PlanCall; records?: RecordsRead;
}) {
  const [revision, setRevision] = useState(0);
  const reread = useCallback(() => setRevision((n) => n + 1), []);
  // The visible heading names the student; the work's title is already on the list above, so it is only in
  // the section's name (two works of one student stay two named sections).
  const heading = t.work.replace("{name}", name);
  return (
    <section aria-label={t.workLabel.replace("{name}", name).replace("{title}", title)} data-testid="mentor-work-plan">
      <h2>{heading}</h2>
      <StagesCard key={revision} mentor documentId={documentId} current={current} onSessionEnd={onSignedOut} />
      <PlanActions documentId={documentId} onChanged={reread} onSignedOut={onSignedOut} call={plan} />
      <AgreedCard documentId={documentId} base={base} onSignedOut={onSignedOut} read={records} />
      <WorkMessages role="teacher" documentId={documentId} current={current} onSessionEnd={onSignedOut} />
    </section>
  );
}
