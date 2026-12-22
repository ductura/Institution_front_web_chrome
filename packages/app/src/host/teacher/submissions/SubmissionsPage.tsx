"use client";

// PIL-D2-PREDAJE: the page that mounts TeacherSubmissions (WEB-1502) with the real port. The page
// title and frame are the shared TeacherFrame, as the other teacher pages of one assignment.
// PIL-D1-BEZ-OCJENE: the grade route decides what is offered. A regular assignment gets the downloads (WEB-1902)
// under the list; a practice one gets the calm note "Probni zadatak se ne ocjenjuje" above it and no grade or
// export action.
import { useCallback, useMemo, useState } from "react";

import { createApi, goToSignIn } from "../../../../../../src/client/api.ts";
import type { SubmissionsCall } from "../../../../../../src/client/teacher-submissions.ts";
import { useHost } from "../../context";
import { TeacherFrame } from "../shell/TeacherPage";
import BulkDownload from "./bulk/BulkDownload";
import ExportActions from "../n17/ExportActions";
import type { BulkCall } from "./bulk/contract";
import { GradeGate, PracticeNotice, useGradeRead } from "./grade/GradeGate";
import { gradeSlot, type GradeCall } from "./grade/contract";
import TeacherSubmissions from "./TeacherSubmissions";
import ObjectionsList from "./prigovori/ObjectionsList";
import type { Call as RubricCall } from "../work/rubric/port";
import { submissionsMessages as text } from "./messages.hr";
import { clientSubmissionsPort, signInReturn, workHref } from "./port";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useAssignmentNames } from "./names";
import GradingSwitch from "../anonymous-grading/GradingSwitch";
import { OFFER_ENABLE } from "../anonymous-grading/offer";
import type { TeacherCall } from "../../../../../../src/client/teacher-reads.ts";
import { clientHistoryCall, type HistoryTransport } from "./history/port";
import type { SkupnoCall } from "./skupno/contract";
import { skupnoPort } from "./skupno/port";
import type { ObjavaCall } from "./objava/contract";
import { objavaPort } from "./objava/port";
import styles from "./submissions.module.css";

export function TeacherSubmissionsPage({ assignmentId }: { assignmentId: string }) {
  const { base } = useHost();
  const signIn = useCallback(() => goToSignIn(signInReturn(base, assignmentId)), [base, assignmentId]);
  // The casts as in the other host pages (Merlin, N-01): createApi is generic over every operation id,
  // each call type names only the operations its module reads; the client checks each answer against the contract.
  const call = useMemo(() => createApi(), []);
  const port = useMemo(() => clientSubmissionsPort(call as unknown as SubmissionsCall, signIn), [call, signIn]);
  const history = useMemo(() => clientHistoryCall(call as unknown as HistoryTransport), [call]);
  const skupno = useMemo(() => skupnoPort(call as unknown as SkupnoCall, signIn), [call, signIn]);
  const objava = useMemo(() => objavaPort(call as unknown as ObjavaCall, signIn), [call, signIn]);
  // ARH-S8c: hiding or showing the names changes the ids of the works, so every list is read again from the start.
  const [reload, setReload] = useState(0);
  const { names, hidden } = useAssignmentNames(call as unknown as TeacherCall, assignmentId, signIn, reload);
  const [seenHidden, setSeenHidden] = useState<string | null>(null);
  if (hidden && seenHidden !== assignmentId) setSeenHidden(assignmentId);
  const changed = useCallback(() => setReload((n) => n + 1), []);
  const workLink = useCallback((documentId: string) => appHref(base, workHref(documentId)), [base]);
  const grade = useGradeRead(call as unknown as GradeCall, assignmentId, signIn);
  const practice = gradeSlot(grade.read) === "practice";
  return (
    <TeacherFrame title={text.pageTitle} lead={text.pageLead}>
      {(OFFER_ENABLE || seenHidden === assignmentId) && (
        <GradingSwitch call={call} assignmentId={assignmentId} offerEnable={OFFER_ENABLE} onChanged={changed} onSignedOut={signIn} />
      )}
      {practice && <PracticeNotice />}
      <TeacherSubmissions key={`predaje-${reload}`} port={port} assignmentId={assignmentId} names={names} history={history} workHref={workLink} onSignedOut={signIn} skupno={skupno} objava={objava} />
      {!practice && (
        <GradeGate read={grade.read} onRetry={grade.retry}>
          <BulkDownload key={`zip-${reload}`} namesHidden={hidden} call={call as unknown as BulkCall} assignmentId={assignmentId} onSignedOut={signIn}>
            {/* NF-N-IZVOZ-WEB: the status of every student of this assignment as CSV or Excel, with the personal-data note. */}
            <div className={styles.status}>
              <ExportActions scope="assignment" id={assignmentId} label={text.pageTitle} noteId="predaje-izvoz-napomena" />
            </div>
          </BulkDownload>
        </GradeGate>
      )}
      {/* NF-N-PRIGOVOR-WEB: the objections to the published assessments of this assignment; answered in the review of the work. */}
      <ObjectionsList key={`prigovori-${reload}`} call={call as RubricCall} assignmentId={assignmentId} names={names} workHref={workLink} onSignedOut={signIn} />
    </TeacherFrame>
  );
}
