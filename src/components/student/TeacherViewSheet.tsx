"use client";

/**
 * The student's "Kako vidi nastavnik" view on /rad (#732 item 7, contract
 * 6396547184 §2 and 6404284308). The text, the comment marks, the process
 * summary and what the record cannot show are drawn by the teacher's own
 * components from the same routes (`LiveText`, `SummaryCard`,
 * `RecordLimits`), so the student sees what the teacher sees (PRODUCT §5
 * rule 5). The workspace places that information beside the read-only text.
 */

import { useMemo, useRef, type ReactNode } from "react";

import type { SessionMark } from "@/client/session-marks";
import EditorShell from "@/components/editor/layout/EditorShell";
import { SheetThemeSwitch } from "@/components/shell/SheetFrame";
import { blockText, placeThreads } from "@/components/teacher/comment-place";
import LiveText, { LiveTextStatus, liveStopped, openMarks, useLiveView, type LiveTextProps } from "@/components/teacher/LiveText";
import RecordLimits from "@/components/teacher/RecordLimits";
import SummaryCard from "@/components/teacher/SummaryCard";
import { useComments } from "@/components/teacher/TeacherComments";
import { editorPanelLayoutsHr, messagesHr as t } from "@/lib/i18n/messages.hr";
import { deriveChapters } from "../../../packages/editor-core/src/document/document/chapters";

import { TeacherViewPanelHead, TeacherViewRail, type RailRow } from "./TeacherViewRail";
import styles from "./TeacherViewSheet.module.css";

export default function TeacherViewSheet({ documentId, session, heading, renderV4, renderText, workspace }: {
  /** The document id returned for the student's own assignment, never the address. */
  documentId: string;
  session: SessionMark | null;
  /** The sheet's h1, the same as in writing. */
  heading: ReactNode;
  renderV4?: LiveTextProps["renderV4"];
  renderText?: LiveTextProps["renderText"];
  workspace?: { header: ReactNode; details: ReactNode; rail?: { heading: string; sub?: string; rows: readonly RailRow[]; foot?: RailRow; panelLabel: string } };
}) {
  const { view, current } = useLiveView(documentId, session);
  const stopped = liveStopped(view);
  const comments = useComments(documentId, current, !stopped);
  const threads = !stopped && comments.outcome?.kind === "ok" ? comments.outcome.threads : [];
  const marks = openMarks(placeThreads(view.document, threads));
  const text = useRef<HTMLDivElement>(null);
  const presentedDocument = stopped ? null : view.document;
  const chapters = useMemo(() => {
    if (!presentedDocument) return [];
    // Number the visible headings the same way as the writing outline for every supported snapshot version.
    return deriveChapters({
      schemaVersion: 1,
      nodes: presentedDocument.nodes.flatMap((node) => node.type === "heading" ? [{
        id: node.id, type: "heading", level: node.level,
        children: [{ type: "text", text: blockText(node), marks: [] }],
      }] : []),
    }).chapters;
  }, [presentedDocument]);
  const detailCards = <>
    {!stopped && <SummaryCard documentId={documentId} current={current} />}
    <RecordLimits />
  </>;

  if (workspace) {
    const jump = (id: string) => {
      const chapter = Array.from(text.current?.querySelectorAll<HTMLElement>("[data-node-id]") ?? [])
        .find((element) => element.dataset.nodeId === id);
      if (!chapter) return;
      chapter.tabIndex = -1;
      chapter.focus({ preventScroll: true });
      chapter.scrollIntoView({ block: "start" });
    };
    return (
      <EditorShell header={workspace.header} status={<div className={styles.status}><LiveTextStatus view={view} /></div>}
        railLabel={t.workspace.structureLabel} panelLabel={t.workspace.panelTabs} closeLabel={editorPanelLayoutsHr.close}
        tools={<div className={styles.tools}><SheetThemeSwitch /></div>}
        rail={(navigate) => workspace.rail ? <TeacherViewRail navLabel={t.outline.label} heading={workspace.rail.heading} sub={workspace.rail.sub}
          chaptersLabel={t.workspace.structure} emptyLabel={t.workspace.structureEmpty} rows={workspace.rail.rows} foot={workspace.rail.foot}
          chapters={chapters.map((c) => ({ id: c.blockId, number: String(c.number), title: c.title || t.outline.untitledHeading, level: c.level }))}
          onJump={(id) => navigate(() => jump(id))} /> : <nav aria-label={t.outline.label}>
          <h2 className="rail-section__title">{t.workspace.structure}</h2>
          {chapters.length === 0 ? <p className="rail-empty">{t.workspace.structureEmpty}</p> :
            <ol className="outline">
              {chapters.map((chapter) => <li key={chapter.blockId} className="outline__item" data-level={chapter.level}>
                <button type="button" className="outline__link" onClick={() => navigate(() => jump(chapter.blockId))}>
                  <span className="outline__number">{chapter.number}.</span>{" "}
                  {chapter.title || t.outline.untitledHeading}
                </button>
              </li>)}
            </ol>}
        </nav>}
        panel={workspace.rail
          ? <TeacherViewPanelHead label={workspace.rail.panelLabel}><div className={styles.details}>{workspace.details}{detailCards}</div></TeacherViewPanelHead>
          : <div className={styles.details}>{workspace.details}{detailCards}</div>}>
        <div className={styles.document}>
          {/* No lead line here: the shell's "Kako vidi nastavnik" switch and "Samo za čitanje" already say it. */}
          <LiveText view={view} marks={marks} textRef={text} controlsInShell renderV4={renderV4} renderText={renderText} heading={heading} />
        </div>
      </EditorShell>
    );
  }
  return (
    <div className="sheet-area">
      <p className={`sheet-note ${styles.lead}`}>{t.workspace.teacherViewLead}</p>
      <LiveText view={view} marks={marks} heading={heading} renderV4={renderV4} renderText={renderText} />
      <div className={styles.after}>{detailCards}</div>
    </div>
  );
}
