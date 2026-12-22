"use client";

import type { ReactNode } from "react";

import { appHref } from "@/components/shell/nav";
import { SheetNote, SheetRetry } from "@/components/editor/EditorPage";
import helpStyles from "@/components/editor/help/EditorHelp.module.css";
import type { ScopeRange } from "@/components/editor/StatusBar";
import StatusBar from "@/components/editor/StatusBar";
import type { StudentByline } from "@/components/editor/layout-prefs/StudentMasthead";
import { NoticeInstructions } from "../../editor/assistant-rules/AssistantRules";
import { StatusTools } from "../../editor/status/StatusTools";
import { StatusZoom } from "../../editor/status/StatusZoom";
import { StudentToolbar } from "../../editor/toolbar/StudentToolbar";
import { RubricCard } from "../rubric/RubricCard";
import { useOnline } from "../../../../../../src/client/online-status.ts";
import { OfflineBanner } from "../work/frame";
import { StudentWorkFrame } from "../work/StudentWorkFrame";
import { workText } from "../work/messages.hr";
import { StartWork } from "./StartWork";
import { startFrame, type StartFrame } from "./start-frame";

/**
 * The empty text work shares the writing frame; only the existing Start action creates its real document.
 * ED-OGL-1: the frame is the one of a started work, whole from the first moment: the same toolbar, status bar and
 * save chip. There is no document yet, so every control that needs one is off, and says why in its tooltip.
 */
export function StartWorkWorkspace({ assignmentId, base, title, byline, header, headerNote, range = null, profile = null, start = startFrame("no", true), onRetry, onOpened }: {
  assignmentId: string;
  base: string;
  title: string;
  byline: StudentByline;
  header: ReactNode;
  headerNote?: ReactNode;
  /** The assignment's word range, for the length line of the status bar. */
  range?: ScopeRange;
  /** The faculty's short name for the bar's "<profile> Lekta" label (the same one a started work shows). */
  profile?: string | null;
  /** What was read about the start; the student may already have written alone, so "empty" is said only when known. */
  start?: StartFrame;
  /** Reads the team's state again, offered only when it was not read. */
  onRetry?: () => void;
  onOpened: () => void;
}) {
  const online = useOnline();
  const notStarted = start.note;
  return <StudentWorkFrame base={base} title={title} byline={byline} header={header} headerNote={headerNote}
    tools={<div className={helpStyles.toolbar} data-student-tools="" title={notStarted}>
      <StudentToolbar workPartsKey={`ductura.editor.work-parts:not-started:${assignmentId}`} assignmentId={assignmentId} />
    </div>}
    status={<StatusBar save={null} idleText={start.chip} length={{ words: start.words, range }} online={online}
      zoom={<><StatusZoom /><StatusTools exportOff={notStarted} /></>} profile={profile} />}
    rightSections={{
      commentsAvailable: false,
      review: <><NoticeInstructions assignmentId={assignmentId} />
        <RubricCard assignmentId={assignmentId} here={appHref(base, `/student/radni-prostor/${assignmentId}`)} /></>,
    }}>
    <OfflineBanner />
    <SheetNote>{notStarted}</SheetNote>
    {start.retry && onRetry && <SheetRetry label={workText.retry} onRetry={onRetry} />}
    <StartWork assignmentId={assignmentId} title={title} onOpened={onOpened} />
  </StudentWorkFrame>;
}
