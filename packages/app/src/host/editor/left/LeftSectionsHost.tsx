"use client";

// WEB-2126: the sections of the left panel (Zahtjevi, Prikazi i fusnote,
// Odloženo, Napredak, Rokovi, Nit rada). Only what the work itself holds is
// shown; the faculty's rules, the revision deadline and the sources count come
// from the server and say "nedostupno" until it gives them. ED-37 (P2-6): the
// submission deadline is the assignment's `dueAt`, which the page already reads;
// the mentorship's milestones and consultations come from mentor-dates.ts, and
// the rail footer sets the words against the assignment's range (ED-37, dio 3).
import { completionColor, Button, Dialog, TextField } from "@ductura/ui";
import { Fragment, lazy, memo, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { createApi } from "../../../../../../src/client/api.ts";
import { readRevisionDue, type RevisionDueResult } from "../../../../../../src/client/revision-due.ts";
import { createTocStore, EMPTY_TOC, goToHeading } from "../../../../../editor-core/src/outline/index.ts";
import { requestPanel } from "../../../../../../src/components/editor/layout-prefs/open-panel.ts";
import { requestWorkHistory } from "../../../../../../src/components/editor/commands/work-history-event.ts";
import { requestRevealSection } from "../../../../../../src/components/editor/layout-prefs/reveal-section.ts";
import { workWordCounts } from "./word-counts";
import { useLocalDocumentId, useLocalEditor, useLocalEditorIfAny, useLocalSignedOut, useLocalWordsIfAny } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { openCommentsLabel } from "@/components/editor/layout-prefs/panel-counts";
import { useSaveStateShown } from "@/components/editor/save-state/save-state-store";
import { useOpenCommentTotal } from "../comments/CommentCard";
import { startWizardEvent } from "./chapter-menu-event";
import { insertSkeleton } from "./left-insert";
import { useChapterDues } from "./use-chapter-dues";
import type { DuesApi } from "../draft-panel/chapter-dues";
import { dueDayHr } from "../draft-panel/draft-model";
import {
  allObservations, assistHr, BalancePanel, distribute, holesOf, EMPTY_NOTES, loadNotes, nextSteps, NextStepCard, notesKey, parseNotes, QuickJump, ResumeCard, loadSeen, saveSeen, whatsNew, WhatsNewCard, type Change, type Seen,
  StartWizard, ThreadPanel, withLast, withSelfNote, withTargets, workStatus, type AssistChapter, type JumpKind, type JumpPlace, type NextStepInput,
  type StepTarget, type WorkNotes, type WorkRange,
} from "../assist";
import { EMPTY_HELP, helpDocumentOf } from "./chapter-help";
import { ChapterLength } from "../chapter-length/ChapterLength";
import { Milestones } from "../chapter-length/Milestones";
import { WorkPlanner } from "../chapter-length/WorkPlanner";
import { useChapterTargets } from "../chapter-length/use-chapter-targets";
import {
  addDeadline, daysUntil, EMPTY_THREAD, goalStatus, MAX_HYPOTHESES, pagesOf, parseDeadlines, parseStash, parseThread, preview,
  progressRatio, zagrebDay, type OwnDeadline, type StashItem,
} from "./left-model";
import { readMentorDates, type MentorDates, type MentorDatesCall } from "./mentor-dates";
import { dragPicture } from "./drag-picture";
import { BoxList } from "./BoxList";
import { leftHr as t } from "./messages.hr";
import { announceDeviceChange, consumeStashItem, figurePosition, keepStashRange, useDeviceChange, useDeviceValue, useEditorRead, useWorkFigures, useWorkSnapshot } from "./use-left";
import { jumpToBlock } from "../right/jump";
import { dragStash, restoreFromStash } from "./stash-restore";
import { selectionInUse } from "../text-focus";
import { EMPTY_PLAN, parsePlan } from "../../../../../../src/components/editor/work-head/work-local.ts";
import { FacultyExamTerms } from "./FacultyExamTerms";
import { Icon } from "../shell/sample-icons";
import { ChapterCoach } from "./ChapterCoach";
import { ChapterQuestion } from "./ChapterQuestion";
import { messagesHr } from "@/lib/i18n/messages.hr";
import { RailThesis } from "./RailThesis";
import { ChecklistsMount } from "./checklists/ChecklistsMount";
import type { LeftSections } from "../../../../../../src/components/editor/layout-prefs/LeftPanel.tsx";
import { momentHr } from "../../student/work/frame";
import { SourceNotebookHost } from "../source-notebook/SourceNotebookHost";
import { PdfReaderHost } from "../pdf-reader/PdfReaderHost";
import { SourceSearchHost } from "../source-search/SourceSearchHost";
import { citationRange } from "../../../../../../src/components/editor/citations/citation-document.ts";
import { documentSources } from "../../../../../../src/components/editor/sources/proofs/proof-sources.ts";
import { useSessionGoal } from "../writing-session/session-goal";
import { Entry } from "../../../../../../src/components/editor/panels/parts";
import type { Editor } from "@tiptap/core";
import deadlineStyles from "./Deadlines.module.css";
import styles from "./Left.module.css";
import oglStyles from "../shell/ogl-dialog.module.css";
import { Quiet } from "../shell/sample-parts";

type Props = { workId: string };
/** The submission deadline of the assignment (an instant), or null when the page has none. */
type Due = { dueAt?: string | null };

/** Whole Zagreb days to the deadline ("za 3 dana" / "prošlo je 2 dana"), or null without a readable one. */
function dueDays(dueAt: string | null | undefined, now: Date): string | null {
  const day = dueAt ? zagrebDay(dueAt) : null;
  const days = day === null ? null : daysUntil(day, now);
  return days === null ? null : days < 0 ? t.deadlines.late(-days) : t.deadlines.in(days);
}

/** Whole days to the deadline (negative once passed), or null without a usable deadline; feeds the work planner. */
function dueDaysCount(dueAt: string | null | undefined, now: Date): number | null {
  const day = dueAt ? zagrebDay(dueAt) : null;
  return day === null ? null : daysUntil(day, now);
}

/** "15. 12. 2099., 23:59, za 3 dana", or null when there is no readable deadline. */
function dueLine(dueAt: string | null | undefined, now: Date): string | null {
  if (!dueAt) return null;
  const moment = momentHr(dueAt);
  if (moment === null || zagrebDay(dueAt) === null) return null;
  const days = dueDays(dueAt, now);
  return days === null ? moment : `${moment}, ${days}`;
}

/** The rail footer (prototype rail.js `foot`): words against the assignment's range, then the days to the deadline. */
function railFootLine(words: number, range: { min: number; max: number } | null, dueAt: string | null | undefined, now: Date): string {
  // ED-PIKSEL (prototype rail.js `foot`): "140 od 2 000 riječi" (STUD-2, the package's `.goal`), and ", još N dana" only while the deadline has not passed.
  const days = dueDaysCount(dueAt, now);
  const scope = t.progress.footer(words, range?.min ?? null, range?.max ?? null);
  return days === null || days < 0 ? scope : `${scope}, ${t.progress.daysLeft(days)}`;
}

const wordsOf = (editor: Editor) => workWordCounts(editor.state.doc).total;

/** Subscribe to the delayed fallback only when the journal has no count. Zero is a known count. */
export function useWorkWords(): number {
  const journal = useLocalWordsIfAny();
  const editor = useLocalEditorIfAny();
  const fallback = useEditorRead(journal === null ? editor : null, wordsOf, 0, Object.is);
  return journal ?? fallback;
}

/** A lower part of the left column by its id (layouts a and c draw it as a Details; layout b as a tab, so none is found). */
const railSection = (body: ParentNode, id: string) =>
  body.querySelector<HTMLDetailsElement>(`[data-rail-sections] details[data-rail-section="${id}"]`);
/** STUD-2: a part sits inside one of the package's rows (`data-rail-group`); opening the part opens its row too. */
function openRailSection(section: HTMLDetailsElement, open: boolean) {
  section.open = open;
  const group = section.parentElement?.closest<HTMLDetailsElement>("details[data-rail-group]");
  if (open && group) group.open = true;
}
/** ED-37 (dio 3): the footer under the left panel's sections, read from the text as it is. */
type DayStart = { readonly day: string; readonly words: number };
const parseDayStart = (raw: unknown): DayStart | null => {
  const r = raw as Partial<DayStart> | null;
  return r && typeof r.day === "string" && typeof r.words === "number" && Number.isFinite(r.words) && r.words >= 0 ? { day: r.day, words: r.words } : null;
};
/**
 * ED-OGL (sample workspace.js `progress`): "Današnji cilj" is the words written today against the daily goal of "Moj plan".
 * The sample counts from the words at load (`startWords`); here the first count of the day is kept on this device.
 */
function useDailyGoal(workId: string | undefined, total: number, now: Date): { written: number; goal: number } | null {
  const [plan] = useDeviceValue("plan", workId ?? "", parsePlan, EMPTY_PLAN);
  const [start, setStart] = useDeviceValue("day-start", workId ?? "", parseDayStart, null);
  const day = zagrebDay(now.toISOString()) ?? "";
  // An empty count is the text not read yet, so the day starts at the first words the page knows.
  useEffect(() => { if (workId && total > 0 && start?.day !== day) setStart({ day, words: total }); }, [workId, total, start?.day, day, setStart]);
  if (!workId || !plan.goal) return null;
  const from = start?.day === day ? start.words : total;
  return { written: Math.max(0, total - from), goal: plan.goal };
}
// The status bar already combines the signed receipt and the latest confirmed snapshot.
// A blocked tab cannot know when the other tab last sent its changes.
const RailReceipt = memo(function RailReceipt() {
  const shown = useSaveStateShown();
  const at = !shown?.blocked && shown?.confirmedAt;
  const when = useMemo(() => at ? momentHr(at) : null, [at]);
  return when ? <small data-foot-receipt="">{t.progress.receipt(when)}</small> : null;
});

const RailDetails = memo(function RailDetails({ dueAt, editor, documentId }: Due & { editor: Editor | null; documentId: string }) {
  const count = useOpenCommentTotal(editor, documentId);
  const due = useMemo(() => dueAt ? momentHr(dueAt) : null, [dueAt]);
  return <span className={styles.footDetails}>
    {due && <small data-foot-deadline="">{t.progress.assignmentDue(due)}</small>}
    <RailReceipt />
    {count !== null && <small data-foot-comments="">{openCommentsLabel(count)}</small>}
  </span>;
});

function RailFooter({ range, dueAt, workId, now = new Date() }: Due & { range: { min: number; max: number } | null; workId?: string; now?: Date }) {
  const total = useWorkWords();
  const editor = useLocalEditorIfAny();
  const documentId = useLocalDocumentId();
  // Prototype `.rfoot` is a button: it opens the "Napredak" section above it.
  const openProgress = (event: { currentTarget: HTMLElement }) => {
    const body = event.currentTarget.closest("[data-panel-scroll]") ?? event.currentTarget.ownerDocument;
    const section = railSection(body, "progress");
    if (!section) { requestRevealSection("progress"); return; }
    openRailSection(section, true);
    section.scrollIntoView?.({ block: "nearest" });
  };
  // STUD-2 (package `.goal`): the scope as a label with its percent, a thin meter, then the words line as before.
  // With a writing session's word goal running, the meter is "Današnji cilj": the words written in it against the goal.
  const daily = useDailyGoal(workId, total, now);
  const today = useSessionGoal() ?? daily;
  const goal = today ? today.goal : range ? (range.min || range.max) : 0;
  const done = today ? today.written : total;
  const percent = goal > 0 ? Math.min(100, Math.round((100 * done) / goal)) : null;
  // Keep the progress target below the read-only status lines, clear of the scrolling chapter controls.
  return <>
    <RailDetails editor={editor} documentId={documentId} dueAt={dueAt} />
    <button type="button" className={styles.footButton} data-rail-foot="" data-foot-kind={today ? "today" : "scope"} onClick={openProgress}>
      {percent !== null && <span data-foot-head=""><b>{today ? t.progress.today : t.progress.scope}</b><em>{percent} %</em></span>}
      {percent !== null && <span data-foot-meter="" aria-hidden="true"><i style={{ width: `${percent}%`, backgroundColor: completionColor(percent, 100) }} /></span>}
      <small data-foot-words="">{today ? t.progress.todayWords(today.written, today.goal) : railFootLine(total, range, dueAt, now)}</small>
    </button>
  </>;
}
const newId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`);

function Requirements({ heading = true }: { heading?: boolean }) {
  const snap = useWorkSnapshot();
  const targets = useChapterTargets(true);
  const rows = snap.headings.flatMap((h, i) => {
    const goal = h.id ? targets.get(h.id) : undefined;
    return goal ? [{ h, goal, words: snap.words[i] ?? 0 }] : [];
  });
  return (
    <div className={styles.stack}>
      {heading && <h3>{t.requirements.heading}</h3>}
      {rows.length === 0 ? <p className={styles.muted}>{t.requirements.none}</p> : (
        <ul className={styles.list}>
          {rows.map(({ h, goal, words }) => {
            const status = goalStatus(words, goal);
            return (
              <li key={h.id ?? h.pos} className={styles.item}>
                <span>{h.number}. {h.title}<br /><ChapterLength words={words} target={goal} /></span>
                <span className={styles.chip}>{status === "met" ? t.requirements.met : status === "below" ? t.requirements.below(goal.min ?? 0) : t.requirements.above(goal.max ?? 0)}</span>
              </li>
            );
          })}
        </ul>
      )}
      <p className={styles.muted}>{t.requirements.rulesUnavailable}</p>
    </div>
  );
}

/**
 * ED-PIKSEL (prototype rules.js `R.card`), ED-DIZ (panel): the requirements line at the foot of "Što sada": what the rules are,
 * how many are open and how many are met. The faculty's profile does not reach the app yet, so the rules are what the work itself
 * holds (the chapters' ranges); it opens the section "Zahtjevi" below.
 */
function RequirementsLine() {
  const snap = useWorkSnapshot();
  const targets = useChapterTargets(true);
  const states = snap.headings.flatMap((h, i) => {
    const goal = h.id ? targets.get(h.id) : undefined;
    return goal ? [goalStatus(snap.words[i] ?? 0, goal)] : [];
  });
  const todo = states.filter((s) => s !== "met").length;
  const ok = states.length - todo;
  // The rules open in a dialog of the sample's look (Daniel 19. 12.), no longer by unfolding the section inside the panel.
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" data-requirements-card="" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span className="rq-p">{t.requirements.cardRules}</span>
        <span className="rq-n">
          {todo > 0 ? <b className="todo">{t.requirements.cardTodo(todo)}</b> : <b className="ok">{t.requirements.cardAllOk}</b>}
          {todo > 0 && ok > 0 && `, ${t.requirements.cardOk(ok)}`}
        </span>
      </button>
      {/* Outside the "Što sada" card, whose button rules would otherwise reach the dialog's own buttons. */}
      {open ? createPortal(
        <Dialog open sheet title={t.requirements.heading} onClose={() => setOpen(false)}>
          <Requirements heading={false} />
          <div className={oglStyles.foot}><Quiet onClick={() => setOpen(false)}>{t.requirements.close}</Quiet></div>
        </Dialog>, document.body,
      ) : null}
    </>
  );
}

// Keep the changing document context outside the lists. Only the editor
// instance, their own subscriptions and a change of work can refresh them.
function Figures() {
  const editor = useLocalEditor();
  return <FigureList editor={editor} />;
}

const FigureList = memo(function FigureList({ editor }: { editor: Editor | null }) {
  const figures = useWorkFigures(editor);
  const editable = useEditorRead(editor, (e) => e.isEditable, false);
  const go = (row: (typeof figures)[number]) => {
    if (!editor || editor.isDestroyed) return;
    const pos = figurePosition(editor, figures, row);
    if (pos === undefined) return;
    editor.chain().setTextSelection(Math.min(pos + 1, editor.state.doc.content.size)).scrollIntoView().focus().run();
  };
  // The prototype lists tables and figures first and the footnotes under their own "Fusnote" heading, each with its own empty line.
  const visuals = figures.filter((f) => f.kind !== "footnote");
  const notes = figures.filter((f) => f.kind === "footnote");
  // ED-POB-39: the note is changed in its own window, the one that a double click on its number opens.
  const edit = (f: (typeof figures)[number]) => {
    if (!editor || editor.isDestroyed || !editor.isEditable) return;
    const pos = figurePosition(editor, figures, f);
    if (pos === undefined || !jumpToBlock(editor, pos)) return;
    const mark = editor.view.nodeDOM(pos);
    if (mark instanceof HTMLElement) mark.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 2 }));
  };
  const row = (f: (typeof figures)[number], label: string, number?: number) => (
    <li key={label} className={number === undefined ? styles.item : `${styles.item} ${styles.noteRow}`}>
      <span {...(f.image && editor && !editor.isDestroyed && editable ? {
        draggable: true, title: t.figures.dragPicture,
        onDragStart: (event: React.DragEvent<HTMLSpanElement>) => {
          const pos = figurePosition(editor, figures, f);
          if (pos === undefined || !editor.isEditable) event.preventDefault();
          else dragPicture(editor, f.image!, pos, event.nativeEvent);
        },
      } : {})}>{label}{f.text ? `, ${preview(f.text, 40)}` : ""}</span>
      <Button tone="quiet" onClick={() => go(f)}>{t.figures.go}</Button>
      {number !== undefined && editable && <Button tone="quiet" aria-label={t.figures.editFootnote(number)} onClick={() => edit(f)}>{t.figures.edit}</Button>}
    </li>
  );
  return (
    <div className={styles.stack}>
      {visuals.length === 0 ? <p className={styles.muted}>{t.figures.noVisuals}</p> : <ol className={styles.list}>{visuals.map((f, i) => row(f, `${t.figures[f.kind]} ${i + 1}`))}</ol>}
      <h3>{t.figures.footnotes}</h3>
      {notes.length === 0 ? <p className={styles.muted}>{t.figures.noFootnotes}</p> : <ol className={styles.list}>{notes.map((f, i) => row(f, `${t.figures.footnote} ${i + 1}`, i + 1))}</ol>}
      <BoxList editor={editor} />
    </div>
  );
});

/** Prototype rail.js `TL`: the number of stashed pieces, for the "Odloženo N" tab of layout b. */
function useStashCount(workId: string): number {
  return useDeviceValue("stash", workId, parseStash, [])[0].length;
}

function Stash({ workId }: Props) {
  const editor = useLocalEditor();
  return <WorkStash key={workId} workId={workId} editor={editor} />;
}

const WorkStash = memo(function WorkStash({ workId, editor }: Props & { editor: Editor | null }) {
  const stashButton = useRef<HTMLButtonElement>(null);
  const hint = useRef<HTMLParagraphElement>(null);
  const editable = useEditorRead(editor, (e) => e.isEditable, false);
  const [items] = useDeviceValue("stash", workId, parseStash, [], "discard");
  const [message, setMessage] = useState("");
  const live = Boolean(editor && !editor.isDestroyed && editable);
  const stashSelection = () => {
    if (!editor || !live || !editor.isEditable || editor.state.selection.empty || !selectionInUse(editor)) return setMessage(t.stash.selectFirst);
    const result = keepStashRange(editor, workId);
    if (result !== "kept") return setMessage(t.stash[result]);
    editor.chain().deleteSelection().focus().run();
    setMessage(t.stash.stashed);
  };
  const consume = (item: StashItem, restore: boolean, removeButton?: HTMLButtonElement) => {
    if (restore && (!editor || !live || !editor.isEditable)) return;
    const result = consumeStashItem(workId, item, restore && editor ? () => restoreFromStash(editor, workId, item, "caller") : undefined);
    setMessage(result ? t.stash[result] : "");
    if (result === null && removeButton === document.activeElement) (live ? stashButton : hint).current?.focus();
  };
  return (
    <div className={styles.stack}>
      <Button ref={stashButton} tone="quiet" disabled={!live} onClick={stashSelection}>{t.stash.stashSelection}</Button>
      {items.length === 0 ? <p className={styles.muted}>{t.stash.empty}</p> : (
        <ul className={styles.list}>
          {items.map((item) => (
            <li key={item.id} className={styles.item}>
              <span draggable={live} onDragStart={(event) => {
                if (editor && live) dragStash(editor, workId, item, event.nativeEvent, () => setMessage(t.stash.restored));
              }}>{preview(item.text)}</span>
              <span>
                <Button tone="quiet" disabled={!live} onClick={() => consume(item, true)}>{t.stash.restore}</Button>
                <Button tone="quiet" onClick={(event) => consume(item, false, event.currentTarget)}>{t.stash.remove}</Button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p ref={hint} tabIndex={-1} className={styles.muted}>{t.stash.hint}</p>
      <p role="status" className={styles.live}>{message}</p>
    </div>
  );
});

/** `milestonesOf`: the document of a course work, whose teacher-set stages show under the planner; mentored works leave it out. */
function Progress({ dueAt, now = new Date(), milestonesOf }: Due & { now?: Date; milestonesOf?: string }) {
  const due = dueLine(dueAt, now);
  const snap = useWorkSnapshot();
  const sourcesEditor = useLocalEditor();
  // ED-CIJELI: the number of sources the work holds, read from the document; "nedostupno" only for a work that carries no source list.
  const sourceCount = useEditorRead(sourcesEditor, (e) => (Array.isArray(e.state.doc.attrs.sources) ? documentSources({ attrs: { sources: e.state.doc.attrs.sources } }).length : null), null as number | null);
  const targets = useChapterTargets(true);
  const start = useRef<number | null>(null);
  const total = useWorkWords();
  if (start.current === null && snap.headings.length > 0) start.current = total;
  const goals = snap.headings.flatMap((h, i) => (h.id && targets.get(h.id) ? [{ h, goal: targets.get(h.id)!, words: snap.words[i] ?? 0 }] : []));
  const goalSum = goals.reduce((a, g) => a + (g.goal.max ?? g.goal.min ?? 0), 0);
  const met = goals.filter((g) => goalStatus(g.words, g.goal) === "met").length;
  const current = snap.headings[snap.current];
  const goal = current?.id ? targets.get(current.id) : undefined;
  return (
    <div className={styles.stack}>
      <p>{t.progress.words(total)}, {t.progress.pages(pagesOf(total))}</p>
      <p className={styles.muted}>{t.progress.session(total - (start.current ?? total))}</p>
      <p className={styles.muted}>{t.progress.sources}: {sourceCount === null ? t.progress.sourcesUnavailable : sourceCount}</p>
      <p className={styles.muted} data-due={due === null ? undefined : ""}>{t.progress.deadline}: {due ?? t.progress.deadlineUnavailable}</p>
      {goals.length > 0 && <p>{t.progress.goals(met, goals.length)}</p>}
      {goalSum > 0 && <p className={styles.muted}>{t.progress.goalsSum(goalSum)}</p>}
      {current && <p className={styles.muted}>{t.progress.footer(snap.words[snap.current] ?? 0, goal?.min ?? null, goal?.max ?? null)}</p>}
      <h3>{t.progress.byChapter}</h3>
      <ul className={styles.list}>
        {snap.headings.map((h, i) => {
          const g = h.id ? targets.get(h.id) : undefined;
          const ratio = progressRatio(snap.words[i] ?? 0, g);
          return (
            <li key={h.id ?? h.pos}>
              <span>{h.number}. {h.title}, {snap.words[i] ?? 0}</span>
              {ratio !== null && <div className={styles.bar} role="progressbar" aria-label={`${h.number}. ${h.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)}><span style={{ inlineSize: `${ratio * 100}%`, backgroundColor: completionColor(ratio, 1) }} /></div>}
            </li>
          );
        })}
      </ul>
      <WorkPlanner
        chapters={snap.headings.map((h, i) => ({ id: h.id ?? String(h.pos), label: `${h.number}. ${h.title}`, words: snap.words[i] ?? 0, target: h.id ? targets.get(h.id) : undefined }))}
        daysLeft={dueDaysCount(dueAt, now)}
      />
      {milestonesOf && <Milestones documentId={milestonesOf} />}
    </div>
  );
}

/** ED-37 (dio 2): the mentorship's milestones and consultations ahead, as read; nothing is made up. */
function MentorDatesView({ dates }: { dates: MentorDates }) {
  const line = (text: string) => <p>{t.deadlines.mentorship}: <span className={styles.muted}>{text}</span></p>;
  if (dates.kind === "loading") return line(t.deadlines.mentorshipLoading);
  if (dates.kind === "none") return line(t.deadlines.mentorshipNone);
  if (dates.kind === "signedOut") return line(t.deadlines.mentorshipSignedOut);
  if (dates.kind === "unavailable") return line(t.deadlines.mentorshipUnavailable);
  return (
    <div data-mentor-dates="">
      <p>{t.deadlines.mentorship}:{dates.ahead.length === 0 && <> <span className={styles.muted}>{t.deadlines.mentorshipEmpty}</span></>}</p>
      {dates.ahead.length > 0 && (
        <ul className={styles.list}>
          {dates.ahead.map((r) => <li key={`${r.kind}:${r.id}`}>{r.label}, {r.when}, {r.relative}</li>)}
        </ul>
      )}
      {dates.past > 0 && <p className={styles.muted}>{t.deadlines.mentorshipPast(dates.past)}</p>}
    </div>
  );
}

const realMentorDates = (workId: string) => readMentorDates(createApi(), workId);

function MentorDatesBlock({ workId, read = realMentorDates }: Props & { read?: (workId: string) => Promise<MentorDates> }) {
  const [dates, setDates] = useState<MentorDates>({ kind: "loading" });
  useEffect(() => {
    let live = true;
    setDates({ kind: "loading" });
    void read(workId).then((d) => { if (live) setDates(d); }, () => { if (live) setDates({ kind: "unavailable" }); });
    return () => { live = false; };
  }, [workId, read]);
  return <MentorDatesView dates={dates} />;
}

type RevisionRead = (documentId: string) => Promise<RevisionDueResult>;
const realRevisionDue: RevisionRead = (documentId) => readRevisionDue(documentId);

/** B20 / C-16: the open rework round and its date from work.revision-due.get; nothing is made up. */
function RevisionDueLine({ documentId, now, read = realRevisionDue }: { documentId?: string; now: Date; read?: RevisionRead }) {
  type State = RevisionDueResult | { kind: "loading" };
  const [state, setState] = useState<State>({ kind: "loading" });
  useEffect(() => {
    if (!documentId) { setState({ kind: "unavailable" }); return; }
    let live = true;
    setState({ kind: "loading" });
    void read(documentId).then((r) => { if (live) setState(r); }, () => { if (live) setState({ kind: "unavailable" }); });
    return () => { live = false; };
  }, [documentId, read]);
  const text = (s: string) => <span className={styles.muted}>{s}</span>;
  let body: ReactNode;
  if (state.kind === "loading") body = text(t.deadlines.revisionLoading);
  else if (state.kind === "signedOut") body = text(t.deadlines.revisionSignedOut);
  else if (state.kind !== "ready") body = text(t.deadlines.revisionUnavailable);
  else if (state.returned === null) body = text(t.deadlines.revisionNone);
  else {
    const when = dueLine(state.returned.revisionDueAt, now);
    body = when === null ? text(t.deadlines.revisionNoDate(state.returned.round)) : <span data-revision-due="">{t.deadlines.revisionOpen(state.returned.round, when)}</span>;
  }
  return <p>{t.deadlines.revision}: {body}</p>;
}

/**
 * Prototype plus.js `rok`: the student's own chapter deadlines stand among the deadlines, soonest first, as
 * "Vaš rok za 2 Metode, 15. 12. 2026., za 3 dana, postavili ste sami". Chapters come from the editor, days from the work's plan.
 */
function ChapterDueLines({ now, duesApi }: { now: Date; duesApi?: DuesApi }) {
  const editor = useLocalEditorIfAny();
  const store = useMemo(() => createTocStore(editor), [editor]);
  const toc = useSyncExternalStore(store.subscribe, store.getSnapshot, () => EMPTY_TOC);
  const { dues } = useChapterDues(useLocalDocumentId(), duesApi);
  const rows = toc.entries
    .filter((e) => dues[e.key] !== undefined)
    .map((e) => ({ key: e.key, day: dues[e.key]!, chapter: `${e.number} ${e.title.trim()}`.trim() }))
    .sort((a, b) => a.day.localeCompare(b.day));
  if (rows.length === 0) return null;
  return (
    <ul className={styles.list} data-chapter-dues="">
      {rows.map((r) => {
        const days = daysUntil(r.day, now);
        const when = days === null ? "" : `, ${days < 0 ? t.deadlines.late(-days) : t.deadlines.in(days)}`;
        return <li key={r.key} className={styles.item}>{t.deadlines.chapterDue(r.chapter)}, {dueDayHr(r.day)}{when}, {t.deadlines.chapterDueSub}</li>;
      })}
    </ul>
  );
}

function Deadlines({ workId, documentId, dueAt, now = new Date(), readRevision, duesApi }: Props & Due & { documentId?: string; now?: Date; readRevision?: RevisionRead; duesApi?: DuesApi }) {
  const due = dueLine(dueAt, now);
  const [items, setItems] = useDeviceValue<OwnDeadline[]>("deadlines", workId, parseDeadlines, []);
  const [label, setLabel] = useState("");
  const [date, setDate] = useState("");
  const [error, setError] = useState("");
  const add = () => {
    const next = addDeadline(items, label, date, newId());
    if (!next) return setError(t.deadlines.invalid);
    setItems(next);
    setLabel(""); setDate(""); setError("");
  };
  const when = (iso: string) => {
    const days = daysUntil(iso, now);
    return days === null ? "" : days < 0 ? t.deadlines.late(-days) : t.deadlines.in(days);
  };
  return (
    <div className={deadlineStyles.deadlines}>
      <p data-due={due === null ? undefined : ""}>{t.deadlines.submission}: {due ?? <span className={styles.muted}>{t.deadlines.submissionUnavailable}</span>}</p>
      <RevisionDueLine documentId={documentId} now={now} read={readRevision} />
      <FacultyExamTerms />
      <MentorDatesBlock workId={workId} />
      <ChapterDueLines now={now} duesApi={duesApi} />
      <h3>{t.deadlines.own}</h3>
      {items.length === 0 ? <p className={styles.muted}>{t.deadlines.ownEmpty}</p> : (
        <ul className={styles.list}>
          {items.map((d) => (
            <li key={d.id} className={styles.item}>
              <span>{d.label}, {d.date}, {when(d.date)}</span>
              <Button tone="quiet" aria-label={`${t.deadlines.remove}: ${d.label}`} onClick={() => setItems(items.filter((x) => x.id !== d.id))}>×</Button>
            </li>
          ))}
        </ul>
      )}
      <TextField label={t.deadlines.label} value={label} maxLength={80} onChange={(e) => setLabel(e.currentTarget.value)} />
      <TextField label={t.deadlines.date} type="date" value={date} onChange={(e) => setDate(e.currentTarget.value)} error={error || undefined} />
      <Button tone="quiet" onClick={add}>{t.deadlines.add}</Button>
    </div>
  );
}

function Thread({ workId }: Props) {
  const [thread, setThread] = useDeviceValue("thread", workId, parseThread, EMPTY_THREAD);
  const [draft, setDraft] = useState("");
  return (
    <div className={styles.stack}>
      <p><strong>{t.thread.question}:</strong> {thread.question || <span className={styles.muted}>{t.thesis.empty}</span>}</p>
      <h3>{t.thread.hypotheses}</h3>
      {thread.hypotheses.length === 0 ? <p className={styles.muted}>{t.thread.noHypotheses}</p> : (
        <ol className={styles.list}>
          {thread.hypotheses.map((h, i) => (
            <li key={`${i}-${h}`} className={styles.item}>
              <span><strong>{t.thread.hypothesisOf(i + 1)}</strong> {h}</span>
              <Button tone="quiet" aria-label={`${t.thread.removeHypothesis} ${t.thread.hypothesisOf(i + 1)}`}
                onClick={() => setThread({ ...thread, hypotheses: thread.hypotheses.filter((_, j) => j !== i) })}>×</Button>
            </li>
          ))}
        </ol>
      )}
      <TextField label={t.thread.hypothesisText} value={draft} maxLength={500} onChange={(e) => setDraft(e.currentTarget.value)} />
      <Button tone="quiet" disabled={draft.trim() === "" || thread.hypotheses.length >= MAX_HYPOTHESES}
        onClick={() => { setThread({ ...thread, hypotheses: [...thread.hypotheses, draft.trim()] }); setDraft(""); }}>{t.thread.addHypothesis}</Button>
      <h3>{t.thread.wholeWork}</h3>
      <p className={styles.muted}>{t.thread.wholeWorkHint}</p>
    </div>
  );
}

function noteStorage(): Storage | null {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}

/** The cards' own fields (stopping place, message to self, chapter goals) live under their own key: ChapterPanel saves its whole,
 * possibly stale, notes object under `notesKey` and would otherwise wipe them. Roles, plans and tasks are read from `notesKey`. */
const ownKey = (workId: string) => `${notesKey(workId)}.cards`;
const ownOf = (n: WorkNotes) => ({ ...EMPTY_NOTES, lastChapterId: n.lastChapterId, selfNote: n.selfNote, targets: n.targets });
const readNotes = (workId: string): WorkNotes => {
  const own = loadNotesAt(workId);
  return { ...loadNotes(noteStorage(), workId), lastChapterId: own.lastChapterId, selfNote: own.selfNote, targets: own.targets };
};
function loadNotesAt(workId: string): WorkNotes {
  try { return parseNotes(noteStorage()?.getItem(ownKey(workId))); } catch { return EMPTY_NOTES; }
}

/** PL-E09: the place each open work was found at, for the whole visit: a panel opened later must not read this visit's own moves. */
const foundAt = new Map<string, string | null>();
const resumePlace = (workId: string): string | null => foundAt.has(workId) ? foundAt.get(workId)! : readNotes(workId).lastChapterId;

/**
 * PL-E09: keeps the chapter the person stopped at for the next visit. Mounted with the work itself, because the left panel is
 * unmounted whenever it is closed (a phone, a narrow window, focus mode). Opening the work puts the cursor at the start
 * of the text: until the person enters the text or moves to another chapter, that is no new place and the kept one stays.
 */
export function StoppingPlaceHost({ workId }: { workId: string }) {
  return <StoppingPlace key={workId} workId={workId} />;
}

function StoppingPlace({ workId }: { workId: string }) {
  const { editor, current } = useHelpState();
  const [, change] = useWritingNotes(workId);
  const [found] = useState(() => readNotes(workId).lastChapterId);
  const opening = useRef<{ editor: Editor; current: string } | null>(null);
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    foundAt.set(workId, found);
    return () => { foundAt.delete(workId); };
  }, [workId, found]);
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const enter = () => setEntered(true);
    if (editor.isFocused) enter();
    editor.on("focus", enter);
    return () => { editor.off("focus", enter); };
  }, [editor]);
  useEffect(() => {
    if (!editor || current === null) return;
    if (opening.current?.editor !== editor) opening.current = { editor, current };
    if (!entered && opening.current.current === current) return;
    if (readNotes(workId).lastChapterId !== current) change((n) => withLast(n, current));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, current, entered]);
  return null;
}

/** ED-OGL-5 (sample `entry resume`): "Nastavi gdje si stao/la" at the top of the Rad panel; nothing when there is no place to go back to. */
export function ResumeEntry({ workId, editor }: { workId: string; editor: Editor | null }) {
  const chapters = useEditorRead(editor, (i) => helpDocumentOf(i.getJSON()), EMPTY_HELP).chapters;
  // Moving on only updates what the next visit will find.
  const [at] = useState(() => resumePlace(workId));
  const chapter = chapters.find((c) => c.id === at) ?? null;
  if (!chapter || !editor) return null;
  return <Entry icon="BookmarkCheck" title={t.resumeEntry.title} hint={t.resumeEntry.hint(chapter.number, chapter.title)} data-entry="resume"
    onClick={() => { if (!editor.isDestroyed) goToHeading(editor, chapter.id); }} />;
}

/** The student's own writing-help notes of the work (device only), read again when ChapterPanel or another tab writes them. */
export function useWritingNotes(workId: string): [WorkNotes, (change: (current: WorkNotes) => WorkNotes) => void] {
  const [notes, setNotes] = useState<WorkNotes>(() => readNotes(workId));
  useDeviceChange(notesKey(workId), () => setNotes(readNotes(workId)));
  useDeviceChange(ownKey(workId), () => setNotes(readNotes(workId)));
  const change = (apply: (current: WorkNotes) => WorkNotes) => {
    const next = apply(readNotes(workId));
    setNotes(next);
    try {
      noteStorage()?.setItem(ownKey(workId), JSON.stringify(ownOf(next)));
      announceDeviceChange(ownKey(workId));
    } catch { /* a full or blocked store keeps the value for this visit */ }
  };
  return [notes, change];
}

/** ED-36 / EDI-R16: the chapters of the open document as the writing help reads them, the chapter under the cursor, and whether the text can be changed. */
function useHelpState() {
  const editor = useLocalEditor();
  const store = useMemo(() => createTocStore(editor), [editor]);
  const toc = useSyncExternalStore(store.subscribe, store.getSnapshot, () => EMPTY_TOC);
  const help = useEditorRead(editor, (i) => helpDocumentOf(i.getJSON()), EMPTY_HELP);
  const live = useEditorRead(editor, (i) => i.isEditable, false);
  const current = help.chapters.some((c) => c.id === toc.currentKey) ? toc.currentKey : null;
  return { editor, help, live, current };
}

const wizardEvent = startWizardEvent;

/** "Započnite rad": the three-step wizard puts a skeleton into an empty work; the question stays on this device with the thread. */
function StartWork({ workId }: Props) {
  const { editor, help, live } = useHelpState();
  // EDI-R16: the wizard is mounted outside the collapsible sections of the left panel (see `StartWorkHost`), so its dialog is
  // always on a visible page; the cards inside the sections only ask for it with `wizardEvent`.
  const [open, setOpen] = useState(false);
  const onClose = () => setOpen(false);
  useEffect(() => {
    const ask = () => setOpen(true);
    window.addEventListener(wizardEvent, ask);
    return () => window.removeEventListener(wizardEvent, ask);
  }, []);
  const [thread, setThread] = useDeviceValue("thread", workId, parseThread, EMPTY_THREAD);
  return (
    <StartWizard open={open} chapterCount={help.chapters.length} profileLabel={null} onClose={onClose}
      onCreate={(skeleton) => {
        if (!editor || editor.isDestroyed || !live) return false;
        // The title and chapters are the application's: no kind of origin (ORIG-VRSTA-WEB, see left-insert.ts).
        if (!insertSkeleton(editor, skeleton)) return false;
        if (skeleton.question !== "") setThread({ ...thread, question: skeleton.question });
        return true;
      }} />
  );
}

/** MEN-24: per work, for this page visit: the chapters as last left and what differed on first load. */
const sinceSession = new Map<string, { leftAs: Seen | null; since: Change[] | null }>();

/** EDI-R16: "Sljedeći korak", "Nastavi gdje ste stali", "Brzi skok" and "Ravnoteža poglavlja" over the work as it is now. */
function WritingHelp({ workId, range = null, nextStep = true }: Props & { range?: WorkRange | null; nextStep?: boolean }) {
  const { editor, help, live } = useHelpState();
  const total = useWorkWords();
  const [notes, change] = useWritingNotes(workId);
  // Where the person stopped last time, kept for this visit; StoppingPlaceHost saves the place for the next one.
  const [resumeAt] = useState(() => resumePlace(workId));
  const [thread] = useDeviceValue("thread", workId, parseThread, EMPTY_THREAD);
  const { chapters } = help;
  // MEN-24: the words of each chapter as they were left last time. The panel is unmounted when it is closed, so the starting point and
  // the comparison live per work for the whole page visit (sinceSession), not in this component: closing and reopening the panel
  // keeps what was shown, and the comparison is fixed on the first load of the chapters so this visit's own typing is not "new".
  const [session] = useState(() => {
    let kept = sinceSession.get(workId);
    if (!kept) { kept = { leftAs: loadSeen(noteStorage(), workId), since: null }; sinceSession.set(workId, kept); }
    return kept;
  });
  const [since, setSince] = useState<Change[] | null>(session.since);
  useEffect(() => {
    if (since !== null || chapters.length === 0) return;
    const fixed = session.since ?? whatsNew(session.leftAs, chapters);
    session.since = fixed;
    setSince(fixed);
  }, [since, chapters, session]);
  useEffect(() => { if (live && chapters.length > 0) saveSeen(noteStorage(), workId, chapters); }, [live, chapters, workId]);
  const wholeRange: WorkRange = range ?? { min: null, max: null };
  const input = { chapters, thesis: thread.question, roles: notes.roles };
  const todos = chapters.flatMap((c) => (notes.todos[c.id] ?? []).filter((x) => !x.done).slice(0, 1).map((x) => ({ chapterId: c.id, text: x.text })));
  const stepInput: NextStepInput = { ...input, submitted: false, teacherView: false, range: wholeRange, todos };
  const go = (id: string) => { if (editor && !editor.isDestroyed) goToHeading(editor, id); };
  const onGo = (target: StepTarget) => {
    if (target.kind === "chapter") go(target.id);
    else if (target.kind === "wizard") window.dispatchEvent(new Event(wizardEvent));
    else if (target.tab === "work" || target.tab === "comments" || target.tab === "sources") requestPanel(target.tab);
  };
  const resume = chapters.find((c) => c.id === resumeAt) ?? null;
  const hasRange = wholeRange.min !== null && wholeRange.max !== null;
  return (
    <div className={styles.stack} data-writing-help="">
      {nextStep && <NextStepCard steps={nextSteps(stepInput)} onGo={onGo} />}
      <WhatsNewCard changes={since ?? []} onGo={go} />
      <ResumeCard chapter={resume} selfNote={notes.selfNote} editable={live} onGo={go} onSaveNote={(text) => change((n) => withSelfNote(n, text))} />
      <BalancePanel chapters={chapters} targets={notes.targets} status={workStatus(total, wholeRange)} onJump={go}
        canDistribute={live && hasRange}
        onDistribute={() => {
          const targets = distribute(chapters, notes.roles, wholeRange);
          if (!targets) return null;
          change((n) => withTargets(n, targets));
          return Object.keys(targets).length;
        }} />
    </div>
  );
}

/** The places the chips of "Traži naslov" cycle through: the chapters with a hole, and the observations of the writing help. */
function jumpPlaces(chapters: readonly AssistChapter[], input: Parameters<typeof allObservations>[0]): Partial<Record<JumpKind, JumpPlace[]>> {
  return {
    hole: chapters.flatMap((c) => (holesOf([c]).count > 0 ? [{ chapterId: c.id }] : [])),
    obs: allObservations(input).map((o) => ({ chapterId: o.chapterId })),
  };
}

/**
 * ED-PROTO-JEDNAKO (L4): "Traži naslov" and its chips in the rail, under the head of "Struktura" (prototype `railTools`).
 * This is the one place of "Brzi skok" (it is no longer inside "Napredak"). The query belongs to the rail,
 * which filters its rows with it; the chips jump to the next place of their kind, wrapping round.
 */
function RailJump({ workId, query, onQuery }: Props & { query: string; onQuery: (query: string) => void }) {
  const { editor, help } = useHelpState();
  const [notes] = useWritingNotes(workId);
  const [thread] = useDeviceValue("thread", workId, parseThread, EMPTY_THREAD);
  const { chapters } = help;
  const places = jumpPlaces(chapters, { chapters, thesis: thread.question, roles: notes.roles });
  return <QuickJump chapters={chapters} places={places} query={query} onQuery={onQuery}
    onJump={(id) => { if (editor && !editor.isDestroyed) goToHeading(editor, id); }} />;
}

/**
 * ED-PROTOTIP-USKLADI (lijevo): "Sljedeći korak" at the top of the left panel, above the structure, as the
 * prototype's `railTop` (plus.js). The same card the writing help drew inside "Napredak", from the same data:
 * the chapters of the text, the question and roles kept on this device, and the first open task of each chapter.
 * ED-DIZ (panel): named "Što sada", with the requirements line at its foot (it was a second card under it).
 */
function useNextSteps({ workId, range = null }: Props & { range?: WorkRange | null }) {
  const { editor, help, live } = useHelpState();
  const [notes] = useWritingNotes(workId);
  const [thread] = useDeviceValue("thread", workId, parseThread, EMPTY_THREAD);
  const { chapters } = help;
  const todos = chapters.flatMap((c) => (notes.todos[c.id] ?? []).filter((x) => !x.done).slice(0, 1).map((x) => ({ chapterId: c.id, text: x.text })));
  const input: NextStepInput = { chapters, thesis: thread.question, roles: notes.roles, submitted: false, teacherView: false, range: range ?? { min: null, max: null }, todos };
  const onGo = (target: StepTarget) => {
    if (target.kind === "chapter") { if (editor && !editor.isDestroyed) goToHeading(editor, target.id); }
    else if (target.kind === "wizard") window.dispatchEvent(new Event(wizardEvent));
    else if (target.tab === "work" || target.tab === "comments" || target.tab === "sources") requestPanel(target.tab);
  };
  return { steps: nextSteps(input), onGo, live };
}

function NextStepTop(props: Props & { range?: WorkRange | null }) {
  const { steps, onGo } = useNextSteps(props);
  return <NextStepCard steps={steps} onGo={onGo} label={t.requirements.card} foot={<RequirementsLine />} />;
}

const FirstSteps = lazy(() => import("../assist/FirstSteps"));

/** EF-191: the first steps of a practice work, over "Što sada". */
function FirstStepsMount({ workId }: Props) {
  const editor = useLocalEditor();
  return <Suspense fallback={null}><FirstSteps assignmentId={workId} editor={editor} /></Suspense>;
}

/** Panel uređivača: the first of those steps as one gold row over the chapters; nothing when it leads nowhere. */
export function NextStepLead(props: Props & { range?: WorkRange | null }) {
  const { steps, onGo, live } = useNextSteps(props);
  const step = steps[0];
  const target = step?.target;
  if (!step || !target || !live) return null;
  return <button type="button" className={styles.lead} data-bare="" data-rail-lead="" onClick={() => onGo(target)}>
    <Icon name="Lightbulb" size={18} /><span>{step.text}<small>{t.requirements.card}</small></span>
  </button>;
}

/** EDI-R16: "Nit rada" of the writing help (question, hypotheses table, notes on the whole) and the entry to "Započnite rad". */
function ThreadHelp({ workId }: Props) {
  const { editor, help, live } = useHelpState();
  const [thread] = useDeviceValue("thread", workId, parseThread, EMPTY_THREAD);
  const [notes] = useWritingNotes(workId);
  return (
    <div className={styles.stack}>
      <ThreadPanel input={{ chapters: help.chapters, thesis: thread.question, roles: notes.roles, title: help.title }} editable={false} onThesis={() => undefined}
        onJump={(id) => { if (editor && !editor.isDestroyed) goToHeading(editor, id); }} />
      {help.chapters.length === 0 && <Button tone="quiet" disabled={!live} onClick={() => window.dispatchEvent(new Event(wizardEvent))}>{assistHr.wizard.title}</Button>}
    </div>
  );
}

/** ED-CIJELI (B90, prototype tools.js Bilježnica izvora): the notebook of the work's sources, under "Odloženo" in the left panel. */
export function NotebookMount({ documentId }: { documentId: string }) {
  const editor = useLocalEditor();
  const signedOut = useLocalSignedOut();
  const read = useEditorRead(editor, (e) => ({
    sources: documentSources({ attrs: { sources: e.state.doc.attrs.sources } }),
    supported: Array.isArray(e.state.doc.attrs.sources),
    canInsert: Boolean(e.isEditable && citationRange(e.state)),
  }), { sources: [], supported: false, canInsert: false });
  if (!editor || signedOut) return null;
  return <>
    <SourceSearchHost documentId={documentId} sources={read.sources} supported={read.supported} />
    <SourceNotebookHost documentId={documentId} editor={editor} sources={read.sources} canInsert={read.canInsert} supported={read.supported} />
    <PdfReaderHost documentId={documentId} editor={editor} sources={read.sources} canInsert={read.canInsert} supported={read.supported} />
  </>;
}

type SectionKey = "requirements" | "figures" | "stash" | "progress" | "deadlines" | "thread";

/** The sections, keyed as the left panel expects them; "Povijest rada" once the work's document is known. */
export function leftSectionsFor(workId: string, documentId?: string, dueAt?: string | null, range?: WorkRange | null, courseWork = false): Partial<Record<SectionKey | "top" | "thesis" | "lead", ReactNode>> & Pick<LeftSections, "railTools" | "stashCount" | "coach" | "openHistory"> {
  return {
    top: <NextStepTop workId={workId} range={range} />,
    lead: <><FirstStepsMount workId={workId} /><NextStepLead workId={workId} range={range} /></>,
    coach: (headingId) => <Fragment key={headingId}><ChapterQuestion workId={workId} chapterId={headingId} /><ChapterCoach workId={workId} chapterId={headingId} /></Fragment>,
    thesis: <RailThesis workId={workId} />,
    stashCount: () => useStashCount(workId),
    railTools: ({ query, onQuery }) => <RailJump workId={workId} query={query} onQuery={onQuery} />,
    requirements: <><Requirements /><ChecklistsMount workId={workId} /></>, figures: <Figures />, stash: <><Stash workId={workId} />{documentId ? <NotebookMount documentId={documentId} /> : null}</>,
    progress: <><WritingHelp workId={workId} range={range} nextStep={false} /><Progress dueAt={dueAt} milestonesOf={courseWork && documentId ? documentId : undefined} /></>, deadlines: <Deadlines workId={workId} documentId={documentId} dueAt={dueAt} />,
    thread: <><Thread workId={workId} /><ThreadHelp workId={workId} /></>,
    ...(documentId ? { openHistory: () => { requestWorkHistory(); } } : {}),
  };
}

/** The "Započnite rad" wizard, mounted once beside the editor (not in a section of the left panel), so it opens visible and focused. */
export function StartWorkHost({ workId }: Props) {
  return <StartWork workId={workId} />;
}

export { Deadlines, dueLine, Figures, MentorDatesView, NextStepTop, Progress, RailFooter, railFootLine, Requirements, Stash, Thread, ThreadHelp, WritingHelp };
