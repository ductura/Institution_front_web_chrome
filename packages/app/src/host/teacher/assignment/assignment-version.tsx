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
import AssignmentPointsRule from "../../shared/points-rule/AssignmentPointsRule";
import SimilaritySetting from "./SimilaritySetting";
import SourceRuleSetting from "./SourceRuleSetting";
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
    if (read?.kind !== "ready" || copy) return;
    if (showMilestones) {
      milestones.current?.focus({ preventScroll: true });
      return;
    }
    const reveal = () => {
      const target = document.getElementById(window.location.hash.slice(1));
      const panel = target?.closest<HTMLDetailsElement>("details[data-setting]");
      if (!target || !panel) return;
      panel.open = true;
      target.focus({ preventScroll: true });
      target.scrollIntoView?.({ block: "start" });
    };
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [showMilestones, copy, read]);

  if (showMilestones) {
    return (
      <AssignmentPage framed title="Međurokovi" read={read} retry={retry} unavailable={t.unavailable} missing={t.missing}>
        {(current, href) => <div className={ui.version}>
          <div className={ui.toolbar}>
            <p>{current.title}</p>
            <a href={href(path)}>Uredi zadatak</a>
          </div>
          <div id="medurokovi" tabIndex={-1} ref={milestones} role="group" aria-label="Međurokovi zadatka">
            <AssignmentMilestones assignmentId={assignmentId} opensAt={current.opensAt} dueAt={current.dueAt} />
          </div>
          <p className={ui.unavailable}>Međurokovi nisu dostupni za ovaj zadatak.</p>
        </div>}
      </AssignmentPage>
    );
  }

  return (
    <AssignmentPage framed title={t.title} read={read} retry={retry} unavailable={t.unavailable} missing={t.missing}>
      {(current, href) => <div className={ui.version} data-task-step="version">
        <div className={ui.toolbar}>
          <div className={ui.identity}>
            <span>Polazna verzija {current.versionNo}</span>
            <strong>{current.title}</strong>
          </div>
          {!publishedDates ? <AssignmentCopy current={current} href={href} startOpen={copy} />
            : copyPublished ? <PublishedCopy version={publishedDates} path={path} href={href} />
            : <Button tone="quiet" onClick={() => setCopyPublished(true)}>{copyText.title}</Button>}
          <details className={ui.jump}>
            <summary>Dijelovi zadatka</summary>
            <nav aria-label="Dijelovi zadatka" onClick={event => {
              if (!(event.target instanceof HTMLAnchorElement) || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
              const target = document.getElementById(event.target.hash.slice(1));
              const panel = target?.closest<HTMLDetailsElement>("details[data-setting]");
              if (panel) panel.open = true;
            }}>
              <a href="#uredivanje">Uredi zadatak</a>
              <a href="#promjene">Pregled izmjena</a>
              <a href="#obavijest-zadatka">Obavijest studentima</a>
              <a href="#predaja-zadatka">Pravila predaje</a>
              <a href="#kriteriji-zadatka">Kriteriji vrednovanja</a>
              <a href="#medurokovi">Međurokovi</a>
              <a href="#pitanje-izjava">Pitanje uz izjavu</a>
            </nav>
          </details>
        </div>
        <div className={ui.editor} id="uredivanje" tabIndex={-1}>
          <AssignmentVersionForm current={current} backHref={href("/nastavnik/moji-kolegiji")} onReload={retry} onPublished={setPublished} />
        </div>
        <div className={ui.settings}>
          <details data-setting="">
            <summary>Obavijest studentima</summary>
            <div className={ui.notice} id="obavijest-zadatka" tabIndex={-1}>
              {publishedDates && <p className="note">Prikaz obavijesti odnosi se na polaznu verziju {current.versionNo}.</p>}
              <NoticePreview fields={{ versionNo: current.versionNo, dueAt: current.dueAt, aiPolicy: current.aiPolicy, aiPurposes: current.aiPurposes, importAllowed: current.importAllowed, wordMin: current.wordMin ?? null, wordMax: current.wordMax ?? null, aiPurposeReasons: current.aiPurposeReasons }} />
              <DocumentKindReadBack current={current} />
              <PracticeReadBack current={current} />
              {practiceOf(current) && <PracticeFeedbackSetting key={assignmentId} assignmentId={assignmentId} />}
            </div>
          </details>
          <details data-setting="">
            <summary>Pravila predaje</summary>
            <div id="predaja-zadatka" tabIndex={-1}><SubmissionRulesLive assignmentId={assignmentId} /></div>
          </details>
          {!practiceOf(current) && <AssignmentPointsRule key={`bodovi-${assignmentId}`} assignmentId={assignmentId} />}
          <SimilaritySetting key={assignmentId} assignmentId={assignmentId} />
          <SourceRuleSetting key={`izvori-${assignmentId}`} assignmentId={assignmentId} />
          <details data-setting="">
            <summary>Kriteriji vrednovanja</summary>
            <div id="kriteriji-zadatka" tabIndex={-1}><RubricLive assignmentId={assignmentId} /></div>
          </details>
          <details data-setting="">
            <summary>Međurokovi</summary>
            <div id="medurokovi" tabIndex={-1} role="group" aria-label="Međurokovi zadatka">
              <AssignmentMilestones assignmentId={assignmentId} opensAt={publishedDates?.opensAt ?? current.opensAt} dueAt={publishedDates?.dueAt ?? current.dueAt} />
            </div>
          </details>
          <details data-setting="">
            <summary>Pitanje uz izjavu</summary>
            <div id="pitanje-izjava" tabIndex={-1}><QuestionLive assignmentId={assignmentId} /></div>
          </details>
        </div>
      </div>}
    </AssignmentPage>
  );
}
