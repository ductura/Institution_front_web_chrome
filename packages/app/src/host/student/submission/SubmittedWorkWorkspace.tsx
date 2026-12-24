"use client";

import type { Editor } from "@tiptap/core";
import { useState, type ComponentProps, type ReactNode } from "react";

import { appHref } from "@/components/shell/nav";
import { Icon } from "../../teacher/n06/StudioIcons";
import { replayLink } from "../../teacher/n09/entry";
import replay from "../../submitted/replay.module.css";
import { SheetNote } from "@/components/editor/EditorPage";
import { WorkspaceDocument } from "@/components/editor/experience/WorkspaceDocument";
import { useSubmittedMentorPreview } from "@/components/editor/experience/mentor-view";
import { messagesHr } from "@/lib/i18n/messages.hr";
import { StudentWorkFrame } from "../work/StudentWorkFrame";
import StudentFacts, { StudentTimeline, useStudentSummary } from "./StudentFacts";
import { SubmittedWork } from "./SubmittedWork";
import { submittedWorkHr } from "./submitted-work.messages.hr";

/** The receipt's snapshot supplies the outline; this workspace never opens a writing journal. */
type SubmittedProps = Omit<ComponentProps<typeof StudentWorkFrame>, "children" | "readOnly" | "toolbarIntro" | "status"> & {
  assignmentId: string;
  documentId: string | undefined;
  revision: number | undefined;
  /** The submission shown; its text keeps the citation style it was submitted in. */
  submissionId: string | undefined;
  banner: ReactNode;
  status: ReactNode | ((words: number | null) => ReactNode);
};

export function SubmittedWorkWorkspace(props: SubmittedProps) {
  // A new receipt must not inherit the previous text, word count or preview while it loads.
  return <ReceiptWorkspace key={JSON.stringify([props.assignmentId, props.documentId, props.revision, props.submissionId])} {...props} />;
}

function ReceiptWorkspace({ assignmentId, documentId, revision, submissionId, banner, status, ...frame }: SubmittedProps) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [words, setWords] = useState<number | null>(null);
  useSubmittedMentorPreview(words === null ? undefined : documentId, revision);
  // ED-MENTOR-POGLED: how the work came about (timeline, facts) is shown only here, on the submitted work.
  const summary = useStudentSummary(documentId ?? null);
  const replayHref = appHref(frame.base, `/student/radni-prostor/${encodeURIComponent(assignmentId)}/reprodukcija`);
  return <WorkspaceDocument.Provider value={editor}>
    <StudentWorkFrame {...frame} status={typeof status === "function" ? status(words) : status} readOnly toolbarIntro="locked"
      leftSections={{ ...frame.leftSections, footer: <>{frame.leftSections?.footer}
        {words !== null && <span data-submitted-word-count="">{submittedWorkHr.words.replace("{count}", String(words))}</span>}</> }}>
      {banner}
      {documentId !== undefined && revision !== undefined && words !== null && (
        <div className={replay.strip}>
          <strong className={replay.version}><Icon name="check" size={16} />Predana verzija V{revision}</strong>
          <a className={replay.play} href={replayLink(replayHref, "work", { kind: "step", index: 0 }) + "&predano=" + revision}>
            <Icon name="play" />Reprodukcija predane verzije
          </a>
        </div>
      )}
      {documentId !== undefined && <>
        <StudentTimeline documentId={documentId} summary={summary} replayHref={replayHref} />
        <StudentFacts assignmentId={assignmentId} documentId={documentId} summary={summary} replayHref={replayLink(replayHref, "submitted")} />
      </>}
      <SheetNote>{messagesHr.editor.submittedReadOnly}</SheetNote>
      <SubmittedWork assignmentId={assignmentId} documentId={documentId} revision={revision} submissionId={submissionId} showToolbar={false} onEditor={setEditor} onWordCount={setWords} />
    </StudentWorkFrame>
  </WorkspaceDocument.Provider>;
}
