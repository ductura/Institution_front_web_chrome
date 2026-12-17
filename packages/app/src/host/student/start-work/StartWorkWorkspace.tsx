"use client";

import type { ReactNode } from "react";

import { appHref } from "@/components/shell/nav";
import { SheetNote } from "@/components/editor/EditorPage";
import type { StudentByline } from "@/components/editor/layout-prefs/StudentMasthead";
import { NoticeInstructions } from "../../editor/assistant-rules/AssistantRules";
import { RubricCard } from "../rubric/RubricCard";
import { OfflineBanner } from "../work/frame";
import { StudentWorkFrame } from "../work/StudentWorkFrame";
import { workText } from "../work/messages.hr";
import { StartWork } from "./StartWork";

/** The empty text work shares the writing frame; only the existing Start action creates its real document. */
export function StartWorkWorkspace({ assignmentId, base, title, byline, header, headerNote, status, onOpened }: {
  assignmentId: string;
  base: string;
  title: string;
  byline: StudentByline;
  header: ReactNode;
  headerNote?: ReactNode;
  status: ReactNode;
  onOpened: () => void;
}) {
  return <StudentWorkFrame base={base} title={title} byline={byline} header={header} headerNote={headerNote} status={status}
    rightSections={{
      commentsAvailable: false,
      review: <><NoticeInstructions assignmentId={assignmentId} />
        <RubricCard assignmentId={assignmentId} here={appHref(base, `/student/radni-prostor/${assignmentId}`)} /></>,
    }}>
    <OfflineBanner />
    <SheetNote>{workText.notStarted}</SheetNote>
    <StartWork assignmentId={assignmentId} title={title} onOpened={onOpened} />
  </StudentWorkFrame>;
}
