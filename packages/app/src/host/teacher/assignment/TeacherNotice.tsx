"use client";

import { readAssignmentVersion } from "@/client/teacher-assignment";
import { messagesHr } from "@/lib/i18n/messages.hr";
import { NoticePreview } from "../publish/NoticePreview";
import { AssignmentPage, useAssignmentRead } from "./page-state";
import ui from "./AssignmentVersion.module.css";

/** A teacher opening the notice must never be prompted to acknowledge it as a student. */
export default function TeacherNotice({ assignmentId }: { assignmentId: string }) {
  const path = `/nastavnik/zadatak/${encodeURIComponent(assignmentId)}`;
  const [read, retry] = useAssignmentRead(path, () => readAssignmentVersion(assignmentId));
  const text = messagesHr.teacher.newVersion;
  return (
    <AssignmentPage framed title={read?.kind === "ready" ? read.value.title : "Zadatak"}
      read={read} retry={retry} unavailable={text.unavailable} missing={text.missing}>
      {(current, href) => <div className={ui.version}>
        <nav className={ui.toolbar} aria-label="Radnje zadatka">
          <a className="btn" href={href(path + "/predaje")}>Predaje zadatka</a>
          <a className="btn secondary" href={href(path + "/uredi")}>Uredi zadatak</a>
        </nav>
        {current.instructions && <p>{current.instructions}</p>}
        <div className={ui.notice}>
          <NoticePreview fields={{ ...current, wordMin: current.wordMin ?? null, wordMax: current.wordMax ?? null }} />
        </div>
      </div>}
    </AssignmentPage>
  );
}
