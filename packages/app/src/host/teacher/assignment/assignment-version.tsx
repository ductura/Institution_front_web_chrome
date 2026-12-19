"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";

import { readAssignmentVersion } from "@/client/teacher-assignment";
import AssignmentVersionForm, { type PublishedVersionDates } from "@/components/teacher/AssignmentVersionForm";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { AssignmentCopy } from "../assignment-copy/AssignmentCopy";
import { NoticePreview } from "../publish/NoticePreview";
import { DocumentKindReadBack } from "../assignment-form/DocumentKindField";
import AssignmentMilestones from "../assignment-milestones/AssignmentMilestones";
import RubricLive from "../rubric/RubricLive";
import { PracticeReadBack } from "../assignment-form/PracticeField";
import { practiceOf } from "../assignment-form/form-checks";
import { QuestionLive } from "../assignment-form/QuestionField";
import { AssignmentPage, useAssignmentRead } from "./page-state";
import SubmissionRulesLive from "./SubmissionRulesLive";
import PracticeFeedbackSetting from "./PracticeFeedbackSetting";

const t = messagesHr.teacher.newVersion;

export default function AssignmentVersionPage({ assignmentId }: { assignmentId: string }) {
  const path = `/nastavnik/zadatak/${encodeURIComponent(assignmentId)}/uredi`;
  const [read, retry] = useAssignmentRead(path, () => readAssignmentVersion(assignmentId));
  const [published, setPublished] = useState<PublishedVersionDates | null>(null);
  const publishedDates = read?.kind === "ready" && published?.assignmentId === read.value.assignmentId
    && published.versionNo > read.value.versionNo ? published : null;
  // NZ-1: "Kopiraj zadatak" on the course card opens the copy dialog here.
  const copy = useSearchParams().get("kopiraj") === "1";

  return (
    <AssignmentPage framed title={t.title} read={read} retry={retry} unavailable={t.unavailable} missing={t.missing}>
      {(current, href) => <>
        <AssignmentCopy current={current} href={href} startOpen={copy} />
        <NoticePreview fields={{ versionNo: current.versionNo, dueAt: current.dueAt, aiPolicy: current.aiPolicy, aiPurposes: current.aiPurposes, importAllowed: current.importAllowed, wordMin: current.wordMin ?? null, wordMax: current.wordMax ?? null, aiPurposeReasons: current.aiPurposeReasons }} />
        <PracticeReadBack current={current} />
        {practiceOf(current) && <PracticeFeedbackSetting key={assignmentId} assignmentId={assignmentId} />}
        <DocumentKindReadBack current={current} />
        <AssignmentVersionForm current={current} backHref={href("/nastavnik/moji-kolegiji")} onReload={retry} onPublished={setPublished} />
        <SubmissionRulesLive assignmentId={assignmentId} />
        <RubricLive assignmentId={assignmentId} />
        <AssignmentMilestones assignmentId={assignmentId} opensAt={publishedDates?.opensAt ?? current.opensAt} dueAt={publishedDates?.dueAt ?? current.dueAt} />
        <QuestionLive assignmentId={assignmentId} />
      </>}
    </AssignmentPage>
  );
}
