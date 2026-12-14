"use client";

import type { Editor } from "@tiptap/core";
import { useState, type ComponentProps, type ReactNode } from "react";

import { appHref } from "@/components/shell/nav";
import { Icon } from "../../teacher/n06/StudioIcons";
import { replayLink } from "../../teacher/n09/entry";
import replay from "../../submitted/replay.module.css";
import { SheetNote } from "@/components/editor/EditorPage";
import { WorkspaceDocument } from "@/components/editor/experience/WorkspaceDocument";
import { messagesHr } from "@/lib/i18n/messages.hr";
import { StudentWorkFrame } from "../work/StudentWorkFrame";
import { SubmittedWork } from "./SubmittedWork";
import { submittedWorkHr } from "./submitted-work.messages.hr";

/** The receipt's snapshot supplies the outline; this workspace never opens a writing journal. */
export function SubmittedWorkWorkspace({ assignmentId, documentId, revision, banner, status, ...frame }: Omit<ComponentProps<typeof StudentWorkFrame>, "children" | "readOnly" | "toolbarIntro" | "status"> & {
  assignmentId: string;
  documentId: string | undefined;
  revision: number | undefined;
  banner: ReactNode;
  status: ReactNode | ((words: number | null) => ReactNode);
}) {
  const [editor, setEditor] = useState<Editor | null>(null);
  const [words, setWords] = useState<number | null>(null);
  return <WorkspaceDocument.Provider value={editor}>
    <StudentWorkFrame {...frame} status={typeof status === "function" ? status(words) : status} readOnly toolbarIntro="locked"
      leftSections={{ ...frame.leftSections, footer: <>{frame.leftSections?.footer}
        {words !== null && <span data-submitted-word-count="">{submittedWorkHr.words.replace("{count}", String(words))}</span>}</> }}>
      {banner}
      {documentId !== undefined && revision !== undefined && words !== null && (
        <div className={replay.strip}>
          <strong className={replay.version}><Icon name="check" size={16} />Predana verzija V{revision}</strong>
          <a className={replay.play} href={replayLink(
            appHref(frame.base, `/student/radni-prostor/${encodeURIComponent(assignmentId)}/reprodukcija`),
            "work", { kind: "step", index: 0 },
          ) + "&predano=" + revision}>
            <Icon name="play" />Reprodukcija predane verzije
          </a>
        </div>
      )}
      <SheetNote>{messagesHr.editor.submittedReadOnly}</SheetNote>
      <SubmittedWork assignmentId={assignmentId} documentId={documentId} revision={revision} showToolbar={false} onEditor={setEditor} onWordCount={setWords} />
    </StudentWorkFrame>
  </WorkspaceDocument.Provider>;
}
