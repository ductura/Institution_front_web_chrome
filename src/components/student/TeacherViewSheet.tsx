"use client";

/**
 * The student's "Kako vidi nastavnik" view on /rad (#732 item 7, contract
 * 6396547184 §2 and 6404284308). The text, the comment marks, the process
 * summary and what the record cannot show are drawn by the teacher's own
 * components from the same routes (`LiveText`, `SummaryCard`,
 * `RecordLimits`), so the student sees what the teacher sees (PRODUCT §5
 * rule 5). The preview is read only. The summary and the limits stand
 * under the text in the student's workspace.
 */

import type { ReactNode } from "react";

import type { SessionMark } from "@/client/session-marks";
import { placeThreads } from "@/components/teacher/comment-place";
import LiveText, { liveStopped, openMarks, useLiveView, type LiveTextProps } from "@/components/teacher/LiveText";
import RecordLimits from "@/components/teacher/RecordLimits";
import SummaryCard from "@/components/teacher/SummaryCard";
import { useComments } from "@/components/teacher/TeacherComments";
import { messagesHr as t } from "@/lib/i18n/messages.hr";

import styles from "./TeacherViewSheet.module.css";

export default function TeacherViewSheet({ documentId, session, heading, renderV4 }: {
  /** The document id returned for the student's own assignment, never the address. */
  documentId: string;
  session: SessionMark | null;
  /** The sheet's h1, the same as in writing. */
  heading: ReactNode;
  renderV4?: LiveTextProps["renderV4"];
}) {
  const { view, current } = useLiveView(documentId, session);
  const stopped = liveStopped(view);
  const comments = useComments(documentId, current, !stopped);
  const threads = !stopped && comments.outcome?.kind === "ok" ? comments.outcome.threads : [];
  const marks = openMarks(placeThreads(view.document, threads));

  return (
    <div className="sheet-area">
      <p className={`sheet-note ${styles.lead}`}>{t.workspace.teacherViewLead}</p>
      <LiveText view={view} marks={marks} heading={heading} renderV4={renderV4} />
      <div className={styles.after}>
        {stopped ? null : <SummaryCard documentId={documentId} current={current} />}
        <RecordLimits />
      </div>
    </div>
  );
}
