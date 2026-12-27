"use client";

// ED-OGL-RAD (sample `workPane`, workspace.js 226): the head of the "Rad" tab. The title row, the name of the work and the
// sample's command rows in the sample's order, with its words and glyphs. Each row goes through a door the page already has
// (the palette's), so nothing is built twice; plan, minutes, templates and origin open windows of their own (WorkWindows); a row whose page-side door is missing is dimmed with the reason. Never a dot "·".
import { useState, type ReactNode } from "react";

import { useAssignmentNotice } from "../../../../packages/app/src/host/editor/assistant-rules/assistant-rules";
import { ImagesRow } from "../../../../packages/app/src/host/editor/image/ImagesRow";
import { imageHostHr } from "../../../../packages/app/src/host/editor/image/messages.hr";
import { useOnline } from "../../../client/online-status.ts";
import { requestToolbarAction, toolbarActionOffered } from "../../../../packages/app/src/host/editor/toolbar/palette-request";
import { dialogOffered, requestDialog } from "../commands/dialog-request";
import { goToStudentPage } from "../commands/palette-sample-a";
import { requestSampleA, useSampleAOffered } from "../commands/sample-a-request";
import { requestSubmitDialog } from "../commands/submit-dialog-event";
import { requestWorkCompare, requestWorkHistory, workHistoryOffered } from "../commands/work-history-event";
import { OGL_GLYPHS, type OglGlyph } from "../ogl-dialog/glyphs";
import { requestStructureRail } from "../layout-prefs/structure-rail";
import { Group, InnerTitle, TitleRow } from "../panels/parts";
import panel from "../panels/Panels.module.css";
import { dueOf } from "./due";
import { workHeadHr as t } from "./work-head.messages.hr";
import styles from "./WorkHead.module.css";
import { WorkWindows, type WorkWindow } from "./WorkWindows";

type Own = "Folders" | "GraduationCap" | "Target" | "NotebookPen" | "BookCopy" | "ListTree" | "Image";

// Lucide (ISC), the ones the shared glyph sets do not hold yet; the same 24 px grid as the sample's `svg()`.
const own: Record<Own, ReactNode> = {
  Folders: <><path d="M20 17a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3.9a2 2 0 0 1-1.69-.9l-.81-1.2a2 2 0 0 0-1.67-.9H8a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2Z" /><path d="M2 8v11a2 2 0 0 0 2 2h14" /></>,
  GraduationCap: <><path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z" /><path d="M22 10v6" /><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5" /></>,
  Target: <><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="2" /></>,
  NotebookPen: <><path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4" /><path d="M2 6h4" /><path d="M2 10h4" /><path d="M2 14h4" /><path d="M2 18h4" /><path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z" /></>,
  BookCopy: <><path d="M2 16V4a2 2 0 0 1 2-2h11" /><path d="M22 18H11a2 2 0 1 0 0 4h10.5a.5.5 0 0 0 .5-.5v-15a.5.5 0 0 0-.5-.5H11a2 2 0 0 0-2 2v12" /><path d="M5 14H4a2 2 0 1 0 0 4h1" /></>,
  Image: <><rect width="18" height="18" x="3" y="3" rx="2" ry="2" /><circle cx="9" cy="9" r="2" /><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" /></>,
  ListTree: <><path d="M21 12h-8" /><path d="M21 6H8" /><path d="M21 18h-8" /><path d="M3 6v4c0 1.1.9 2 2 2h3" /><path d="M3 10v6c0 1.1.9 2 2 2h3" /></>,
};
type Glyph = Own | OglGlyph;

function Glyph({ name, size = 18 }: { name: Glyph; size?: number }) {
  const common = { className: panel.icon, "aria-hidden": true, width: size, height: size, viewBox: "0 0 24 24", fill: "none",
    stroke: "currentColor", strokeWidth: 1.75, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return name in own
    ? <svg {...common}>{own[name as Own]}</svg>
    : <svg {...common} dangerouslySetInnerHTML={{ __html: OGL_GLYPHS[name as OglGlyph] }} />;
}

/** `entry(...)`: the glyph, `span > b + small`, then the ChevronRight; dimmed and not a door when `onClick` is missing. */
function CommandRow({ id, icon, title, hint, meta, onClick }: { id: string; icon: Glyph; title: string; hint?: string; meta?: string; onClick?: () => void }) {
  return (
    <button type="button" className={onClick ? panel.entry : `${panel.entry} ${styles.off}`} data-command={id}
      aria-disabled={onClick ? undefined : true} onClick={onClick}>
      <Glyph name={icon} />
      <span><b>{title}</b>{meta ? <small>{meta}</small> : !onClick && hint ? <small>{hint}</small> : null}</span>
      <Glyph name="ChevronRight" size={15} />
    </button>
  );
}

export type WorkHeadProps = {
  assignmentId: string;
  /** The name of the work. */
  title: string;
  /** Submitted or signed out: nothing to hand in. */
  readOnly?: boolean;
};

export function WorkHead({ assignmentId, title, readOnly = false }: WorkHeadProps) {
  const online = useOnline();
  const [open, setOpen] = useState<WorkWindow | null>(null);
  const sampleA = useSampleAOffered();
  const door = (ok: boolean, run: () => void): (() => void) | undefined => (ok ? run : undefined);
  const base = `/student/radni-prostor/${encodeURIComponent(assignmentId)}`;
  const history = door(workHistoryOffered(), () => { requestWorkHistory(); });
  const due = dueOf(useAssignmentNotice(assignmentId), new Date());
  type CommandDef = { id: keyof typeof t.commands; icon: Glyph; run?: () => void; hint?: string };
  // Uredjivac-paneli: the sample's rows in three groups instead of one long list; none is left out.
  const work: CommandDef[] = [
    { id: "facts", icon: "FileText", run: door(sampleA, () => { requestSampleA("facts"); }), hint: t.needsPage },
    { id: "rules", icon: "GraduationCap", run: door(dialogOffered("rules"), () => { requestDialog("rules"); }), hint: t.needsPage },
    { id: "structure", icon: "ListTree", run: () => { requestStructureRail(); } },
    { id: "planner", icon: "Target", run: () => { setOpen("planner"); } },
    { id: "lekta", icon: "GraduationCap", run: door(dialogOffered("lekta"), () => { requestDialog("lekta"); }), hint: t.needsPage },
    { id: "works", icon: "Folders", run: () => { goToStudentPage("/student/moji-radovi"); } },
  ];
  const past: CommandDef[] = [
    { id: "history", icon: "History", run: history, hint: t.needsPage },
    { id: "changes", icon: "GitCompare", run: door(toolbarActionOffered("diff"), () => { requestToolbarAction("diff"); }), hint: t.needsPage },
    { id: "compare", icon: "Columns2", run: door(workHistoryOffered(), () => { requestWorkCompare(); }), hint: t.needsPage },
    { id: "origin", icon: "FileClock", run: () => { setOpen("origin"); } },
    { id: "minutes", icon: "NotebookPen", run: () => { setOpen("minutes"); } },
    { id: "templates", icon: "BookCopy", run: () => { setOpen("templates"); } },
  ];
  const handIn: CommandDef[] = [
    { id: "export", icon: "FileDown", run: door(dialogOffered("export"), () => { requestDialog("export"); }), hint: t.needsPage },
    ...(readOnly ? [] : [{ id: "submit" as const, icon: "Send" as const, run: door(online, () => { if (!requestSubmitDialog()) goToStudentPage(`${base}/predaja`, "/predaja"); }) }]),
    { id: "visibility", icon: "Eye", run: door(sampleA, () => { requestSampleA("visibility"); }), hint: t.needsPage },
  ];
  return (
    <div data-work-head="" className={styles.group}>
      <TitleRow title={due === null ? t.title : t.daysLeft(due.days)} />
      {due !== null && <p className={styles.due}>{t.dueAt(due.when)}</p>}
      <InnerTitle>{title || t.untitled}</InnerTitle>
      {([["work", work], ["past", past], ["handIn", handIn]] as const).map(([id, rows]) => <Group key={id} title={t.groups[id]}>
        {rows.map((r) => <CommandRow key={r.id} id={r.id} icon={r.icon} title={t.commands[r.id]} hint={r.hint} onClick={r.run} />)}
        {id === "work" && <ImagesRow assignmentId={assignmentId} row={(meta, onClick) => <CommandRow id="images" icon="Image" title={imageHostHr.space.title} meta={meta} onClick={onClick} />} />}
      </Group>)}
      <WorkWindows assignmentId={assignmentId} open={open} onClose={() => { setOpen(null); }} />
    </div>
  );
}
