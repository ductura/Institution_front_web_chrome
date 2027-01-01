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
import FilteredSubmissions from "./filters/FilteredSubmissions";
import { factsReader, type Task } from "./filters/port";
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
import WithdrawalSwitch from "./history/WithdrawalSwitch";
import { clientHistoryCall, type HistoryTransport } from "./history/port";
import type { SkupnoCall } from "./skupno/contract";
import { skupnoPort } from "./skupno/port";
import { workStylePort } from "./work-style";
import { objavaPort } from "./objava/port";
import styles from "./submissions.module.css";

export function TeacherSubmissionsPage({ assignmentId }: { assignmentId: string }) {
  const { base } = useHost();
  const signIn = useCallback(() => goToSignIn(signInReturn(base, assignmentId)), [base, assignmentId]);
  // One client for every port: each call type names only the operations its module reads, and createApi fits each as it is.
  const call = useMemo(() => createApi(), []);
  const port = useMemo(() => clientSubmissionsPort(call, signIn), [call, signIn]);
  const history = useMemo(() => clientHistoryCall(call), [call]);
  const readFacts = useMemo(() => factsReader(call), [call]);
  const skupno = useMemo(() => skupnoPort(call, signIn), [call, signIn]);
  const objava = useMemo(() => objavaPort(call, signIn), [call, signIn]);
  const workStyle = useMemo(() => workStylePort(call, signIn), [call, signIn]);
  // ARH-S8c: hiding or showing the names changes the ids of the works, so every list is read again from the start.
  const [reload, setReload] = useState(0);
  const { names, hidden, submitted } = useAssignmentNames(call, assignmentId, signIn, reload);
  const changed = useCallback(() => setReload((n) => n + 1), []);
  const workLink = useCallback((documentId: string) => appHref(base, workHref(documentId)), [base]);
  const grade = useGradeRead(call, assignmentId, signIn);
  const practice = gradeSlot(grade.read) === "practice";
  // The page is named by its assignment once that is read; the way back leads to the course's overview.
  const [task, setTask] = useState<Task | null>(null);
  return (
    <div className={styles.page}>
    <TeacherFrame align="start" title={task?.title ?? text.pageTitle} lead={task ? undefined : text.pageLead}
      back={task ? { href: appHref(base, `/nastavnik/zbirni-pregled?kolegij=${encodeURIComponent(task.courseId)}`), label: task.course } : undefined}>
      {practice && <PracticeNotice />}
      <div className={styles.columns}>
      <div className={styles.main}>
      <FilteredSubmissions key={`filtri-${reload}`} port={port} assignmentId={assignmentId} names={names} readFacts={readFacts} onTask={setTask}>
        {(filtered, view, gradeStates) => (
          <TeacherSubmissions key={`predaje-${reload}-${view}`} port={filtered} assignmentId={assignmentId} names={names} history={history} workHref={workLink} onSignedOut={signIn} skupno={skupno} objava={objava} workStyle={workStyle} withdrawalSwitch={false} gradeStates={gradeStates} />
        )}
      </FilteredSubmissions>
      </div>
      <aside className={styles.aside} aria-label={text.side}>
      <WithdrawalSwitch call={history} assignmentId={assignmentId} onSignedOut={signIn} />
      <GradingSwitch call={call} assignmentId={assignmentId} submitted={submitted} onChanged={changed} onSignedOut={signIn} />
      {!practice && (
        <GradeGate read={grade.read} onRetry={grade.retry}>
          <BulkDownload key={`zip-${reload}`} namesHidden={hidden} call={call} assignmentId={assignmentId} onSignedOut={signIn}>
            {/* NF-N-IZVOZ-WEB: the status of every student of this assignment as CSV or Excel, with the personal-data note. */}
            <div className={styles.status}>
              <ExportActions scope="assignment" id={assignmentId} label={text.pageTitle} noteId="predaje-izvoz-napomena" />
            </div>
          </BulkDownload>
        </GradeGate>
      )}
      {/* NF-N-PRIGOVOR-WEB: the objections to the published assessments of this assignment; answered in the review of the work. */}
      <ObjectionsList key={`prigovori-${reload}`} call={call as RubricCall} assignmentId={assignmentId} names={names} workHref={workLink} onSignedOut={signIn} />
      </aside>
      </div>
    </TeacherFrame>
    </div>
  );
}
