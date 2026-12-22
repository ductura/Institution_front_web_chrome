"use client";

import { Button, Details, TabCount } from "@ductura/ui";
import { useEditorState } from "@tiptap/react";
import { type KeyboardEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";

import { editorPanelLayoutsHr as t, messagesHr } from "@/lib/i18n/messages.hr";

import { chapterAt } from "../chapter-at";
import { useWorkspaceEditor } from "../experience/WorkspaceDocument";
import styles from "../SidePanels.module.css";
import { WORK_PANEL_ORDER } from "../experience/work-experience";
import { useContextAlerts } from "./context-alerts";
import { GroupCountReport, OpenCommentsReport, blockingLabel, freshAlertLabel, freshLabel, type CountedGroup, openCommentsLabel } from "./panel-counts";
import { RIGHT_GROUPS, type PanelGroup, type PanelLayout } from "./preferences";

import { PlanTarget } from "../../../../packages/app/src/host/editor/comments/PlanTarget";
import { StudentPanelIcon } from "../../../../packages/app/src/host/editor/right/StudentPanelIcon";
import { MentorTab } from "../../../../packages/app/src/host/editor/right/MentorTab";

/**
 * STUD-4 round 4: the group's own heading (the package shows only that one, e.g. "Provjera" with its icon) replaces the generic
 * panel title; the region keeps the group's name as its accessible name. The title stays when the content has no heading.
 */
function PanelView({ title, children }: { title: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [own, setOwn] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setOwn(Boolean(el.querySelector(":scope > :not([data-panel-title]) :is(h1, h2, h3, [role='heading']), :scope > :is(h1, h2, h3, [role='heading']):not([data-panel-title])")));
    read();
    const watch = new MutationObserver(read);
    watch.observe(el, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, []);
  return <div ref={box} className={styles.rightContent} data-panel-content="" data-own-heading={own ? "" : undefined} role="region" aria-label={title}>
    <h2 data-panel-title="" hidden={own}>{title}</h2>{children}
  </div>;
}

const TAB_ORDER = WORK_PANEL_ORDER;

export type { PanelGroup };
/** `footer` (ED-77): the host's row at the foot of the panel, as the prototype's `#pfoot`; not in the icon strip (c). */
export type RightSections = Partial<Record<PanelGroup, ReactNode>> & {
  /** Before Start there is no document to attach a comment to. */
  commentsAvailable?: boolean;
  footer?: ReactNode;
  /** ED-CIJELI D38 (prototype right.js vContext): the host's notes of the chapter under the cursor, "Za pogledati u tekstu". */
  hints?: ReactNode;
  /** False: the comments stand without the student's Mentor container (the teacher's live view has its own panel). */
  mentorTab?: boolean;
  /** In the live teacher view the dock can open the same composer as the reading toolbar. */
  newComment?: () => void;
};

function ChapterContext({ openGroup, allowed, comments, hints, fresh = 0 }: { allowed: readonly PanelGroup[]; openGroup: (group: PanelGroup) => void; comments?: ReactNode; hints?: ReactNode; fresh?: number }) {
  const editor = useWorkspaceEditor();
  const chapter = useEditorState({ editor, selector: ({ editor: instance }) => {
    if (!instance || instance.isDestroyed) return null;
    const { doc, selection } = instance.state;
    const scope = chapterAt(doc, selection.from);
    if (!scope) return null;
    const lines: string[] = [];
    doc.nodesBetween(scope.from, scope.to, (node) => {
      if (node.type.name !== "paragraph" || !node.textContent.trim()) return false;
      lines.push(node.textContent.trim().split(/(?<=[.!?])\s/u, 1)[0]!);
      return false;
    });
    return { title: scope.title, lines };
  } });
  const reported = useContextAlerts().filter(alert => allowed.includes(alert.group));
  // prune.js `ctxAlerts`: what the mentor wrote since the last look is counted by the panel itself, and shown first.
  const alerts = fresh > 0 && allowed.includes("work") ? [{ key: "fresh", group: "work" as const, text: freshAlertLabel(fresh) }, ...reported] : reported;

  return <>
    <div className={styles.chapterContext}>
      <span>{chapter ? t.writingIn : t.wholeWork}</span>
      <strong>{chapter?.title ?? t.noChapter}</strong>
    </div>
    {alerts.length > 0 && <div className={styles.contextAlerts} data-context-alerts="">
      {alerts.map((alert) => <button key={alert.key} type="button" onClick={() => openGroup(alert.group)}>
        <span>{alert.text}</span><i aria-hidden="true">›</i>
      </button>)}
    </div>}
    {allowed.includes("comments") && <>
      <h2>{t.commentsHere}</h2>
      {/* ED-CIJELI D38: the Comments card itself, which already follows the chapter under the cursor. */}
      {comments}
      <Button tone="quiet" onClick={() => openGroup("comments")}>{t.allComments}</Button>
    </>}
    <h2>{t.hintsHere}</h2>
    {hints ?? <p className="rail-empty">{t.noHints}</p>}
    {allowed.includes("sources") && <>
      <h2>{t.sourcesHere}</h2>
      <Button tone="quiet" onClick={() => openGroup("sources")}>{t.allSources}</Button>
    </>}
    <h2>{t.notesHere}</h2>
    <p className="rail-empty">{t.emptyGroup}</p>
    {chapter !== null && chapter !== undefined && <Details summary={t.chapterOutline}>
      {chapter.lines.length ? <ul>{chapter.lines.map((line, index) => <li key={index}>{line}</li>)}</ul> : <p>{t.noParagraphs}</p>}
    </Details>}
  </>;
}

export function RightPanel({ layout, sections = {}, settings, selection: asked, onSelect, drawer, groups = RIGHT_GROUPS, allowed = RIGHT_GROUPS, sheet = false }: {
  /** STUD-1: the phone's bottom sheet draws the package's two-bubble mark for Mentor. */
  sheet?: boolean;
  layout: PanelLayout;
  /** ED-118: the groups shown, in the person's order (never empty). A hidden group asked for opens the first shown one. */
  groups?: readonly PanelGroup[];
  /** A context shortcut may reveal a hidden group, but never one the host cannot provide. */
  allowed?: readonly PanelGroup[];
  sections?: RightSections;
  settings: ReactNode;
  selection: PanelGroup | null;
  onSelect: (group: PanelGroup | null) => void;
  drawer: boolean;
}) {
  // Reported by the comments card below (useReportOpenComments).
  const [openComments, setOpenComments] = useState(0);
  const [counts, setCounts] = useState<Partial<Record<CountedGroup, number>>>({});
  const reportGroup = useCallback((group: CountedGroup, n: number) => setCounts((prev) => (prev[group] === n ? prev : { ...prev, [group]: n })), []);
  const fresh = counts.work ?? 0;
  const blocking = counts.review ?? 0;
  const selection = asked === null || groups.includes(asked) ? asked : groups[0] ?? null;
  const count = (group: PanelGroup) =>
    group === "comments" && openComments > 0 ? { value: openComments, label: openCommentsLabel(openComments) }
      : group === "work" && fresh > 0 ? { value: fresh, label: freshLabel(fresh) }
        : group === "review" && blocking > 0 ? { value: blocking, label: blockingLabel(blocking) } : undefined;
  const badge = (group: PanelGroup) => { const c = count(group); return c ? <TabCount {...c} /> : null; };
  // Both tabs stay mounted. Share the existing comment session with the work tab.
  const [target, setTarget] = useState<HTMLDivElement | null>(null);
  const tabbed = (layout === "a" || (layout === "c" && sheet)) && groups.includes("work") && sections.work != null;
  const content = (group: PanelGroup) => {
    const node = sections[group] ?? <p className="rail-empty">{t.emptyGroup}</p>;
    if (group === "work" && tabbed) return <>{node}<div ref={setTarget} /></>;
    if (group === "comments") return <PlanTarget.Provider value={tabbed ? target : "inline"}>{node}</PlanTarget.Provider>;
    return node;
  };
  const shown = selection ?? (drawer ? groups[0] : null);
  // STUD-4 (student package `renderRight`): the five tabs always stand in the package's order, whatever order the person keeps.
  const tabOrder = TAB_ORDER.filter((id) => groups.includes(id)).concat(groups.filter((id) => !TAB_ORDER.includes(id)));
  const [picked, setPicked] = useState<PanelGroup | null>(null);
  const openTab = tabOrder.includes(selection ?? picked ?? tabOrder[0]!) ? (selection ?? picked ?? tabOrder[0]!) : tabOrder[0]!;
  const chooseTab = (id: PanelGroup) => { setPicked(id); onSelect(id); };
  const openPlan = tabOrder.includes("work") && sections.work != null ? () => {
    chooseTab("work");
    document.getElementById("right-tab-work")?.focus();
    // The plan stands after the work's head: bring it into view once the tab shows.
    requestAnimationFrame(() => target?.scrollIntoView({ block: "start" }));
  } : undefined;
  const moveTab = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = tabOrder.indexOf(openTab);
    const next = event.key === "ArrowRight" ? (at + 1) % tabOrder.length : event.key === "ArrowLeft" ? (at - 1 + tabOrder.length) % tabOrder.length
      : event.key === "Home" ? 0 : event.key === "End" ? tabOrder.length - 1 : null;
    const id = next === null ? undefined : tabOrder[next];
    if (id === undefined) return;
    event.preventDefault();
    chooseTab(id);
    document.getElementById(`right-tab-${id}`)?.focus();
  };
  // ED-NASTAVNIK-ISTA-LJUSKA: the teacher's own comments panel brings its heading, filters and foot, so it stands without the student's Mentor container.
  const mentorTab = (group: PanelGroup) => sections.mentorTab === false ? content(group)
    : <MentorTab chrome={settings} onOpenPlan={openPlan} canAsk={sections.commentsAvailable !== false}>{content(group)}</MentorTab>;
  const tabLabel = (group: PanelGroup) => group === "comments" && sections.mentorTab === false
    ? messagesHr.workspace.tabComments : t.groups[group];
  const label = (group: PanelGroup) => group === "work" && sections.mentorTab !== false ? t.workFull : tabLabel(group);
  // The comments always stand in the Mentor container, in every layout, so the cards look and behave the same.
  const view = (group: PanelGroup) => <PanelView title={label(group)}>{group === "comments"
    ? mentorTab(group)
    : content(group)}</PanelView>;
  const standaloneSettings = sections.mentorTab === false || !groups.includes("comments")
    || (layout === "b" && selection !== "comments") || (layout === "c" && !sheet && shown !== "comments");
  return <OpenCommentsReport.Provider value={setOpenComments}><GroupCountReport.Provider value={reportGroup}><div className={styles.rightLayout} data-layout={layout} data-drawer={drawer}>
    <div className={styles.rightScroll} data-panel-scroll="">
    {/* STUD-4 round 5: in the tabs layout the settings button has no place at the end of the tab row (the package has none); it stands in the Mentor tab's "⋯" menu. */}
    {standaloneSettings && <div className={styles.rightSettings} data-right-settings={sheet ? "sheet" : "panel"}>{settings}</div>}
    {layout === "a" && <div className="panel-tabs right-tabs" data-right-tabs="">
      <div role="tablist" aria-label={messagesHr.workspace.panelTabs} className="right-tabs__list" onKeyDown={moveTab}>
        {tabOrder.map((id) => <button key={id} type="button" role="tab" id={`right-tab-${id}`} aria-selected={id === openTab} aria-controls={`right-panel-${id}`}
          tabIndex={id === openTab ? 0 : -1} className="right-tabs__tab" data-group={id} onClick={() => chooseTab(id)}
          aria-label={count(id) ? `${tabLabel(id)}, ${count(id)!.label}` : undefined}>
          <StudentPanelIcon name={id} size={19} />
          <span>{tabLabel(id)}{id === "comments" && badge(id)}</span>
        </button>)}
      </div>
      {/* Every panel stays mounted, the closed ones hidden: the comments card marks its anchors in the text while another tab is open. */}
      {tabOrder.map((id) => <div key={id} role="tabpanel" id={`right-panel-${id}`} aria-labelledby={`right-tab-${id}`} className="panel-tabs__panel right-tabs__panel" hidden={id !== openTab}>
        {id === "comments" ? mentorTab(id) : content(id)}
      </div>)}
    </div>}
    {layout === "b" && <>
      <div className={`${styles.panelHeading} ${styles.contextHeading}`} data-context-heading="">
        {selection ? <>
          <Button tone="quiet" onClick={() => onSelect(null)}>{t.backToContext}</Button>
          {/* The prototype's `.rptt`; the view's own heading below stays for assistive technology. */}
          <b aria-hidden="true">{label(selection)}</b>
        </> : <span>{t.variants.right.b}</span>}
      </div>
      {selection ? view(selection) : <div className={styles.rightContent} data-panel-content="">
        <ChapterContext openGroup={onSelect} allowed={allowed} comments={sections.comments} hints={sections.hints} fresh={fresh} />
        <h2>{t.wholeWork}</h2>
        <div className={styles.workGroups}>
          {groups.map((group) => <Button key={group} tone="quiet" onClick={() => onSelect(group)}>{label(group)}{badge(group)}</Button>)}
        </div>
      </div>}
    </>}
    {layout === "c" && sheet && <>
      <div className={styles.iconStrip} role="tablist" aria-label={messagesHr.workspace.panelTabs} onKeyDown={moveTab}>
        {tabOrder.map((id) => <button key={id} type="button" role="tab" id={`right-tab-${id}`}
          aria-selected={openTab === id} aria-controls={`right-panel-${id}`} tabIndex={openTab === id ? 0 : -1}
          aria-label={count(id) ? `${tabLabel(id)}, ${count(id)!.label}` : undefined} onClick={() => chooseTab(id)}>
          <StudentPanelIcon name={id} size={19} />
          <span>{tabLabel(id)}{id === "comments" && badge(id)}</span>
        </button>)}
      </div>
      {tabOrder.map((id) => <div key={id} id={`right-panel-${id}`} role="tabpanel" aria-labelledby={`right-tab-${id}`}
        hidden={id !== openTab} data-panel-content="" className={styles.rightContent}>
        {id === "comments" ? mentorTab(id) : view(id)}
      </div>)}
    </>}
    {layout === "c" && !sheet && <>
      <div className={styles.iconStrip} role="group" aria-label={messagesHr.workspace.panelTabs}>
        {groups.map((group) => <Button key={group} tone="quiet" aria-pressed={shown === group} title={label(group)}
          onClick={() => onSelect(!drawer && shown === group ? null : group)}>
          <StudentPanelIcon name={group} size={20} />
          <span>{tabLabel(group)}{badge(group)}</span>
        </Button>)}
      </div>
      {shown && view(shown)}
    </>}
    </div>
    {layout !== "c" && sections.footer ? <div className={styles.rightFooter} data-panel-footer="">{sections.footer}</div> : null}
  </div></GroupCountReport.Provider></OpenCommentsReport.Provider>;
}

