"use client";

// WEB-V16-ETAPE-STUDENT: the student's "Etape" section of the "Završni rad" panel. Reads the milestones of the
// work and sends one; the mentor's side (approve, return, deadline) stays in WorkPlan and is not touched.
import { useRef, useState } from "react";

import { Button } from "@ductura/ui";

import { maySubmit, readStudentMilestones, submitMilestone, type StudentMilestone } from "../../../../../../src/client/milestone-submit";
import type { SectionViewProps, ThesisSectionDef } from "../model";
import { stagesStudentHr as t } from "./messages.hr";
import { useRegion } from "../../settings/region/use-region";
import { showDate, stagesRead, type StageList } from "./model";

type Notice = "saved" | "changed" | "unknown" | "sessionExpired";

function Stage({ item, busy, onSubmit }: { item: StudentMilestone; busy: boolean; onSubmit: (id: string) => void }) {
  const region = useRegion("hr");
  const due = showDate(item.dueAt, region, true);
  const revisionDue = showDate(item.revisionDueAt, region, true);
  const submitted = showDate(item.submittedAt, region);
  const approved = showDate(item.approvedAt, region);
  return (
    <li data-testid={`stage-${item.id}`}>
      <strong>{item.title}</strong> <span>{t.states[item.state]}</span>
      {item.description !== "" ? <p>{item.description}</p> : null}
      <p>{t.due}: {due ?? t.noDue}</p>
      {item.state === "submitted" && submitted ? <p>{t.submittedAt}: {submitted}</p> : null}
      {item.state === "approved" && approved ? <p>{t.approvedAt}: {approved}</p> : null}
      {item.state === "revision_requested" ? (
        <>
          {item.revisionComment ? <p>{t.revisionComment}: {item.revisionComment}</p> : null}
          {revisionDue ? <p>{t.revisionDue}: {revisionDue}</p> : null}
        </>
      ) : null}
      {maySubmit(item) ? <Button busy={busy} onClick={() => onSubmit(item.id)}>{t.submit}</Button> : null}
    </li>
  );
}

// The notice outlives the reload: the panel unmounts this view while it reads again, so it is kept per work here.
const notices = new Map<string, Notice>();

function StagesView({ documentId, value, reload }: SectionViewProps<StageList>) {
  const [busy, setBusy] = useState(false);
  const [notice, setNoticeState] = useState<Notice | null>(() => notices.get(documentId) ?? null);
  const setNotice = (next: Notice | null) => {
    if (next === null) notices.delete(documentId); else notices.set(documentId, next);
    setNoticeState(next);
  };
  // A ref, not the state: two clicks in the same tick must send one request.
  const sending = useRef(false);

  const submit = (milestoneId: string) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setNotice(null);
    void submitMilestone(documentId, milestoneId).then((result) => {
      sending.current = false;
      setBusy(false);
      if (result.kind === "saved") { setNotice("saved"); reload(); return; }
      if (result.kind === "promijenjeno") { setNotice("changed"); reload(); return; }
      setNotice(result.kind === "session-expired" ? "sessionExpired" : "unknown");
    });
  };

  return (
    <div>
      {notice ? <p role={notice === "saved" ? "status" : "alert"}>{t[notice]}</p> : null}
      <ul>{value.map((item) => <Stage key={item.id} item={item} busy={busy} onSubmit={submit} />)}</ul>
    </div>
  );
}

export const section: ThesisSectionDef<StageList> = {
  id: "stages-student",
  order: 30,
  title: t.title,
  read: async (documentId, role) => {
    if (role !== "student") return { kind: "notFound" };
    return stagesRead(role, await readStudentMilestones(documentId));
  },
  View: StagesView,
};
