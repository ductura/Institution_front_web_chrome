"use client";

import { Button } from "@ductura/ui";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { readAssignmentVersion } from "@/client/teacher-assignment";
import AssignmentVersionForm, { type PublishedVersionDates } from "@/components/teacher/AssignmentVersionForm";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { assignmentCopyMessages as copyText } from "../assignment-copy/messages.hr";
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

import ui from "./AssignmentVersion.module.css";

const t = messagesHr.teacher.newVersion;

// Only refresh the copy source. Reloading the whole page would discard unsaved milestones and rubric edits.
function PublishedCopy({ version, path, href }: {
  version: PublishedVersionDates; path: string; href: (path: string) => string;
}) {
  const [read, retry] = useAssignmentRead(path, () => readAssignmentVersion(version.assignmentId));
  if (!read || read.kind === "signedOut") return <p role="status">Učitavanje objavljene verzije…</p>;
  if (read.kind !== "ready" || read.value.versionNo < version.versionNo) {
    return <div>
      <p role="alert">Objavljena verzija nije dostupna za dupliciranje.</p>
      <Button tone="secondary" onClick={retry}>{messagesHr.teacherCourses.retry}</Button>
    </div>;
  }
  return <AssignmentCopy current={read.value} href={href} startOpen />;
}

export default function AssignmentVersionPage({ assignmentId }: { assignmentId: string }) {
  const path = `/nastavnik/zadatak/${encodeURIComponent(assignmentId)}/uredi`;
  const [read, retry] = useAssignmentRead(path, () => readAssignmentVersion(assignmentId));
  const [published, setPublished] = useState<PublishedVersionDates | null>(null);
  const [copyPublished, setCopyPublished] = useState(false);
  const publishedDates = read?.kind === "ready" && published?.assignmentId === read.value.assignmentId
    && published.versionNo > read.value.versionNo ? published : null;
  // NZ-1: "Kopiraj zadatak" on the course card opens the copy dialog here.
  const params = useSearchParams();
  const copy = params.get("kopiraj") === "1";
  const milestones = useRef<HTMLDivElement>(null);
  const showMilestones = !copy && params.get("medurokovi") === "1";
  useEffect(() => {
    if (showMilestones && read?.kind === "ready") {
      milestones.current?.focus({ preventScroll: true });
      milestones.current?.scrollIntoView?.({ block: "start" });
    }
  }, [showMilestones, read]);

  return (
    <AssignmentPage framed title={t.title} read={read} retry={retry} unavailable={t.unavailable} missing={t.missing}>
      {(current, href) => <div className={ui.version}>
        <div className={ui.toolbar}>
          <div className={ui.identity}>
            <span>Polazna verzija {current.versionNo}</span>
            <strong>{current.title}</strong>
          </div>
          {!publishedDates ? <AssignmentCopy current={current} href={href} startOpen={copy} />
            : copyPublished ? <PublishedCopy version={publishedDates} path={path} href={href} />
            : <Button tone="quiet" onClick={() => setCopyPublished(true)}>{copyText.title}</Button>}
        </div>
        <details className={ui.jump}>
          <summary>Dijelovi zadatka</summary>
          <nav aria-label="Dijelovi zadatka">
            <a href="#uredivanje">Uredi zadatak</a>
            <a href="#promjene">Pregled izmjena</a>
            <a href="#obavijest-zadatka">Obavijest studentima</a>
            <a href="#predaja-zadatka">Pravila predaje</a>
            <a href="#kriteriji-zadatka">Kriteriji vrednovanja</a>
            <a href="#medurokovi">Međurokovi</a>
            <a href="#pitanje-izjava">Pitanje uz izjavu</a>
          </nav>
        </details>
        <div className={ui.editor} id="uredivanje" tabIndex={-1}>
          <AssignmentVersionForm current={current} backHref={href("/nastavnik/moji-kolegiji")} onReload={retry} onPublished={setPublished} />
        </div>
        <div className={ui.notice} id="obavijest-zadatka" tabIndex={-1}>
          {publishedDates && <p className="note">Prikaz obavijesti odnosi se na polaznu verziju {current.versionNo}.</p>}
          <NoticePreview fields={{ versionNo: current.versionNo, dueAt: current.dueAt, aiPolicy: current.aiPolicy, aiPurposes: current.aiPurposes, importAllowed: current.importAllowed, wordMin: current.wordMin ?? null, wordMax: current.wordMax ?? null, aiPurposeReasons: current.aiPurposeReasons }} />
          <DocumentKindReadBack current={current} />
          <PracticeReadBack current={current} />
          {practiceOf(current) && <PracticeFeedbackSetting key={assignmentId} assignmentId={assignmentId} />}
        </div>
        <div id="predaja-zadatka" tabIndex={-1} className={ui.part}><SubmissionRulesLive assignmentId={assignmentId} /></div>
        <div id="kriteriji-zadatka" tabIndex={-1} className={ui.part}><RubricLive assignmentId={assignmentId} /></div>
        <div id="medurokovi" tabIndex={-1} className={ui.part} ref={milestones} role="group" aria-label="Međurokovi zadatka">
          <AssignmentMilestones assignmentId={assignmentId} opensAt={publishedDates?.opensAt ?? current.opensAt} dueAt={publishedDates?.dueAt ?? current.dueAt} />
        </div>
        <div id="pitanje-izjava" tabIndex={-1} className={ui.part}><QuestionLive assignmentId={assignmentId} /></div>
      </div>}
    </AssignmentPage>
  );
}
