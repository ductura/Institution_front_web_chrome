"use client";

// WEB-2126: the chapter sheet under "Struktura". EDF-1 (ED-PROTO-JEDNAKO L2): as in the prototype (rail.js
// `hSheet`), the state, ↑↓, purpose, note and the chapter's actions open from the "⋯" on its row; the rail
// keeps only the chapter's writing help. The thesis moved up into the rail (RailThesis, ED-PROTO-JEDNAKO L6).
// The "Više radnji" menu is a Popover beside the "…" it was asked from (L2). The state, purpose, note and
// thesis stay on this device; nothing here enters the text, the export or a
// submission. "Pitaj mentora" (ED-48) opens Komentari with a new comment on
// the chapter's title; nothing is sent until the person publishes it.
// ED-48: "Prikaži samo ovo poglavlje" hides the rest of the work on screen
// (only-chapter.ts) until "Prikaži cijeli rad" or the sheet closes.
// ED-36 (C-02, C-03, C-05): the writing help of the chapter sits under the
// note: its role, "Što ovdje ide", what the text shows, the review that marks
// it "gotovo", the plan, own tasks and the sources it cites.
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Button, Dialog, Popover, TextArea, TextField } from "@ductura/ui";

import { createTocStore, EMPTY_TOC, goToHeading, headingPosition, moveChapterInEditor } from "../../../../../editor-core/src/outline/index.ts";
import { useLocalDocumentId, useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { DUE_DAY_MAX, DUE_DAY_MIN, dueDayHr, validDueDay } from "../draft-panel/draft-model";
import { useEscLayer } from "@/components/editor/esc-layers";
import { addSubheading, askAboutChapter, subtreeEnd } from "./chapter-actions";
import { ChapterHelp } from "../assist/ChapterHelp";
import { ChapterLength } from "../chapter-length/ChapterLength";
import { chapterLengthHr as lengthHr } from "../chapter-length/messages.hr";
import { useChapterTargets } from "../chapter-length/use-chapter-targets";
import { loadNotes, notesKey, saveNotes, withPlan, withRole, withTodoAdded, withTodoDone, withTodoRemoved, type NoteStorage, type WorkNotes } from "../assist/work-notes";
import { EMPTY_HELP, helpDocumentOf } from "./chapter-help";
import { useChapterFixes } from "./chapter-fixes";
import { chapterLevelLimit } from "./chapter-level.hr";
import { onChapterMenuRequest } from "./chapter-menu-event";
import { CHAPTER_STATES, defaultState, parseStates, parseTextMap, parseThread, EMPTY_THREAD, withText, type ChapterState } from "./left-model";
import { leftHr as t } from "./messages.hr";
import { toolbarBehaviourHr } from "../toolbar/messages.hr";
import { ONLY_CHAPTER_KEY, onlyChapterKey, onlyChapterPlugin, showOnlyChapter } from "./only-chapter";
import { useChapterDues } from "./use-chapter-dues";
import { ChapterQuestionDialog } from "./ChapterQuestion";
import { announceDeviceChange, useDeviceChange, useDeviceValue, useEditorRead, useWorkSnapshot } from "./use-left";
import { onMenuKeyDown } from "./chapter-menu-keys";
import { Foot, Quiet } from "../shell/sample-parts";
import styles from "./Left.module.css";
import chm from "./ChapterMenu.module.css";
import "./outline-rows.css";

function noteStorage(): NoteStorage | null {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}

/** ED-CIJELI: a chapter's goal as words: "najmanje 800", "do 1200" or "800 do 1200" (the assignment's own limits). */
function goalText(goal: { min: number | null; max: number | null } | undefined): string {
  const min = goal?.min ?? null;
  const max = goal?.max ?? null;
  return min !== null && max !== null ? lengthHr.range(min, max) : min !== null ? lengthHr.minimum(min) : max !== null ? lengthHr.maximum(max) : t.chapter.goalNone;
}

export function ChapterPanel({ workId }: { workId: string }) {
  const editor = useLocalEditor();
  const store = useMemo(() => createTocStore(editor), [editor]);
  const toc = useSyncExternalStore(store.subscribe, store.getSnapshot, () => EMPTY_TOC);
  const snap = useWorkSnapshot();
  const [states, setStates] = useDeviceValue("states", workId, parseStates, {});
  const [purposes, setPurposes] = useDeviceValue("purpose", workId, parseTextMap, {});
  const [notes, setNotes] = useDeviceValue("note", workId, parseTextMap, {});
  const [thread] = useDeviceValue("thread", workId, parseThread, EMPTY_THREAD);
  // B103: chapter deadlines live with the work's plan on the server; the work's id there is the document's.
  const documentId = useLocalDocumentId();
  const duesApi = useChapterDues(documentId);
  // The deadline typed but not yet saved, with the chapter it was typed for (review thread: a draft of chapter A is never
  // saved on chapter B when the menu of B is opened before saving).
  const dueDraft = useRef<{ key: string; day: string } | null>(null);
  const targets = useChapterTargets(editor !== null);
  const [message, setMessage] = useState("");
  const levelNoteId = useId();
  const offNoteId = useId();
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);
  // EF-100: the chapter whose question is being written; the one under the cursor may change while the dialog is open.
  const [questionFor, setQuestionFor] = useState<string | null>(null);
  // The deadline field opens from the "rok" chip (prototype: the chip is the control), not always.
  const [dueOpen, setDueOpen] = useState(false);
  const sheetBox = useRef<HTMLDivElement>(null);
  // What the menu stands beside (the Popover's anchor): the "…" it was asked from, else this sheet.
  const menuAnchor = useRef<HTMLElement | null>(null);
  // The "…" on a chapter row (ED-PROTOTIP-USKLADI) has put the cursor in that chapter; its menu opens beside it.
  useEffect(() => onChapterMenuRequest((anchor) => {
    menuAnchor.current = anchor ?? sheetBox.current;
    setMenu(true);
    setConfirm(false);
  }), []);
  // ED-PANEL-RADNJE (Daniel 9. 12.): the sheet stands on its own right of the left panel, level with the row, never over the panel.
  const menuRect = useCallback(() => {
    const at = menuAnchor.current ?? sheetBox.current;
    return besideRail(at?.getBoundingClientRect() ?? new DOMRect(), at?.closest("aside, [data-drawer-side]")?.getBoundingClientRect().right ?? null);
  }, []);
  // The deletion question and the deadline field are dialogs of their own (the sample's look), not part of the menu.
  const closeMenu = () => setMenu(false);
  useEscLayer(menu, closeMenu, { popover: true, returnTo: () => menuAnchor.current });
  const [dueError, setDueError] = useState("");
  // The Popover does not move the focus in, and it stands after the whole outline in the tab order: on opening, the focus goes
  // to the menu's first action, so a keyboard user is in it at once. When the menu closes with the focus nowhere (an action
  // that closed it, or its own button removed), the focus goes back to the "…" it was opened from.
  const menuBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) {
      const back = menuAnchor.current;
      if (back?.isConnected && (document.activeElement === null || document.activeElement === document.body)) back.focus();
      return;
    }
    const frame = requestAnimationFrame(() => menuBox.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus());
    return () => cancelAnimationFrame(frame);
  }, [menu]);
  const key = toc.currentKey;
  const entry = toc.entries.find((e) => e.key === key);
  const index = toc.entries.findIndex((e) => e.key === key);
  const live = useEditorRead(editor, (i) => i.isEditable, false);
  const helpDoc = useEditorRead(editor, (i) => helpDocumentOf(i.getJSON()), EMPTY_HELP);
  const [workNotes, setWorkNotes] = useState<WorkNotes>(() => loadNotes(noteStorage(), workId));
  // The help under the chapter's row (ChapterCoach) writes the same notes: follow it, or this sheet would save an old copy over it.
  useDeviceChange(notesKey(workId), () => setWorkNotes(loadNotes(noteStorage(), workId)));
  const keepNotes = (next: WorkNotes) => { setWorkNotes(next); if (saveNotes(noteStorage(), workId, next)) announceDeviceChange(notesKey(workId)); };
  // "Prikaži samo ovo poglavlje" lives while this sheet is open; closing it shows the whole work again.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.registerPlugin(onlyChapterPlugin());
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(ONLY_CHAPTER_KEY); };
  }, [editor]);
  const fixes = useChapterFixes(editor, workId, entry && editor && !editor.isDestroyed ? headingPosition(editor.state, entry.key) : null, menu);
  const onlyKey = useEditorRead<string | null>(editor, (i) => onlyChapterKey(i.state), null);

  const onlyTitle = onlyKey === null ? null : toc.entries.find((e) => e.key === onlyKey)?.title ?? "";
  const onlyBanner = onlyTitle === null ? null : (
    <p className={styles.row} role="status">
      <span>{t.chapter.onlyShown(onlyTitle)}</span>
      <Button tone="quiet" onClick={() => { if (editor) showOnlyChapter(editor, null); }}>{t.chapter.showAll}</Button>
    </p>
  );

  if (!entry || !editor || editor.isDestroyed) {
    return <div className={styles.sheet}>{onlyBanner}<p className={styles.muted}>{snap.headings.length === 0 ? t.title.none : t.chapter.none}</p></div>;
  }

  const words = snap.words[index] ?? 0;
  const state: ChapterState = states[entry.key] ?? defaultState(words);
  const pos = headingPosition(editor.state, entry.key);
  const citeCount = helpDoc.chapters.find((c) => c.id === entry.key)?.cites ?? null;
  const due = duesApi.dues[entry.key] ?? null;
  const dueText = due === null ? null : dueDayHr(due);
  const saveDue = async (day: string) => {
    if (day !== "" && !validDueDay(day)) { setMessage(t.chapter.dueInvalid); setDueError(t.chapter.dueInvalid); return; }
    setDueError("");
    const done = await duesApi.set(entry.key, day === "" ? null : day);
    dueDraft.current = null;
    setMessage(done === "saved" ? (day === "" ? t.chapter.dueCleared : t.chapter.dueSaved)
      : done === "conflict" ? t.chapter.dueConflict : done === "uncertain" ? t.chapter.dueUncertain
      : done === "signedOut" ? t.chapter.dueSignedOut : t.chapter.dueFailed);
    setDueOpen(false);
  };

  const move = (direction: "up" | "down") => {
    const canMove = direction === "up" ? toc.canMoveUp : toc.canMoveDown;
    setMessage(canMove && moveChapterInEditor(editor, direction, entry.key) ? t.chapter.moved
      : direction === "up" ? t.chapter.alreadyFirst : t.chapter.alreadyLast);
  };
  const heading = () => (pos === null ? null : editor.state.doc.nodeAt(pos));
  const setLevel = (delta: number) => {
    const node = heading();
    if (!node || pos === null) return;
    const level = Math.min(3, Math.max(1, Number(node.attrs.level) + delta));
    if (level === node.attrs.level) return;
    editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, level }));
    setMenu(false);
  };
  // ED-POB-130: only a chapter of a v5 work can be an appendix; v4 headings have no such attribute.
  const appendix: true | null | undefined = heading()?.attrs.appendix;
  const toggleAppendix = () => {
    const node = heading();
    if (!node || pos === null) return;
    editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, appendix: appendix ? null : true }));
    setMenu(false);
  };
  const addSub = () => {
    const node = heading();
    if (!node || pos === null) return;
    addSubheading(editor, pos, Number(node.attrs.level));
    setMenu(false);
  };
  const rename = () => {
    const node = heading();
    if (!node || pos === null) return;
    editor.chain().setTextSelection({ from: pos + 1, to: pos + node.nodeSize - 1 }).focus().run();
    setMenu(false);
  };
  // ED-48: the question stands on the chapter's title, as a comment the person writes in Komentari.
  const askMentor = () => {
    setMenu(false);
    if (!askAboutChapter(editor, pos)) setMessage(t.chapter.askMentorUntitled);
  };
  const remove = () => {
    const node = heading();
    if (!node || pos === null) return;
    editor.chain().deleteRange({ from: pos, to: subtreeEnd(editor, pos, Number(node.attrs.level)) }).focus().run();
    setConfirm(false);
    setMenu(false);
  };

  const dueChip = due !== null ? t.chapter.dueChip(dueText ?? due) : duesApi.state === "loading" ? t.chapter.dueChipWait
    : duesApi.state === "ready" ? t.chapter.dueChipNone : t.chapter.dueChipUnavailable;
  const goal = targets.get(entry.key);
  // Prototype `chOpts`: the status as one pill track, then one row: the chips at the left, the small ↑ ↓ squares at the right.
  // IDE-R20: what is switched off says why, right where it is. Only the menu's copy carries the id.
  const options = (noteId?: string) => (
    <div className={styles.chOpts}>
      {!live && <p className={styles.muted} id={noteId} data-chapter-off="">{toolbarBehaviourHr.offReadOnly}</p>}
      <div role="group" aria-label={t.chapter.state} title={t.chapter.stateChange} className={styles.seg}>
        {CHAPTER_STATES.map((s) => <button key={s} type="button" disabled={!live} aria-pressed={state === s}
          onClick={() => { setStates({ ...states, [entry.key]: s }); setMessage(t.chapter.saved); }}>{t.chapter.states[s]}</button>)}
      </div>
      <div className={styles.ropts}>
        {goal !== undefined && <span className={styles.chip} data-chapter-goal="">{t.chapter.goalChip(goalText(goal))}</span>}
        <button type="button" className={styles.chip} data-chapter-due-chip="" title={t.chapter.dueTitle}
          aria-haspopup="dialog" onClick={() => { setDueError(""); setDueOpen(true); }}>{dueChip}</button>
        <span className={styles.grow} />
        <button type="button" className={styles.mini} disabled={!live} aria-label={t.chapter.moveUp} title={t.chapter.moveUp} aria-keyshortcuts="Alt+Shift+ArrowUp" onClick={() => move("up")}>↑</button>
        <button type="button" className={styles.mini} disabled={!live} aria-label={t.chapter.moveDown} title={t.chapter.moveDown} aria-keyshortcuts="Alt+Shift+ArrowDown" onClick={() => move("down")}>↓</button>
      </div>
    </div>
  );
  const wordsRow = (
    <div className={styles.rwords}><ChapterLength words={words} target={goal} />{citeCount !== null && `, ${t.chapter.cites(citeCount)}`}</div>
  );
  // "U redu": what is right about the chapter (known only while the sheet is open, when its notes are read).
  const good: string[] = [];
  if (menu && words > 0) {
    if (goal?.min != null && words >= goal.min) good.push(t.chapter.goalReached);
    if (fixes.length === 0) good.push(t.chapter.nothingOpen);
  }
  const info = (
    <div className={styles.rinfo}>
      {wordsRow}
      {fixes.length > 0 && <div className={styles.fl}><b>{t.chapter.fixTitle}</b>{fixes.map((f) => <span key={f.label}>{t.chapter.fixRow(f.label, f.count)}</span>)}</div>}
      {good.length > 0 && <div className={`${styles.fl} ${styles.flOk}`}><b>{t.chapter.okTitle}</b>{good.map((g) => <span key={g}>{g}</span>)}</div>}
    </div>
  );
  const moreLabel = entry.level >= 3 ? t.chapter.moreLabelSub : t.chapter.moreLabel;
  const help = (
    <ChapterHelp input={{ chapters: helpDoc.chapters, thesis: thread.question, roles: workNotes.roles }} chapterId={entry.key}
      notes={workNotes} editable={live} sourceLabels={helpDoc.sourceLabels[entry.key] ?? []}
      onRole={(role) => keepNotes(withRole(workNotes, entry.key, role))}
      onPlan={(text) => keepNotes(withPlan(workNotes, entry.key, text))}
      onTodoAdd={(text) => keepNotes(withTodoAdded(workNotes, entry.key, text, `t${Date.now().toString(36)}`))}
      onTodoDone={(id, done) => keepNotes(withTodoDone(workNotes, entry.key, id, done))}
      onTodoRemove={(id) => keepNotes(withTodoRemoved(workNotes, entry.key, id))}
      onMarkDone={() => { setStates({ ...states, [entry.key]: "done" }); setMessage(t.chapter.saved); }}
      onJump={(id) => { goToHeading(editor, id); }}
      copilot={live ? { workId, title: thread.question || entry.title } : undefined} />
  );
  const inlineMenu = menu && Boolean(menuAnchor.current?.closest("dialog[data-drawer-side]"));
  return (
    <div ref={sheetBox} className={styles.sheet} role="group" aria-label={t.chapter.label}>
      {onlyBanner}
      {/* Prototype `.rsheet` (`chOpts`, `chInfo`): the status, the goal and deadline chips (the goal is the assignment's,
          the deadline is changed from its chip), the move buttons, then the words and the citations. */}
      <div data-chapter-facts="" role="group" aria-label={t.chapter.info} hidden={inlineMenu}>
        {options()}
        {wordsRow}
      </div>
      {/* The mobile drawer is already modal: keep its actions in its scroll flow rather than over its close control. */}
      <Popover open={menu} anchor={menuAnchor} getAnchorRect={menuRect} label={moreLabel} onClose={closeMenu}
        floating={!inlineMenu}>
        <div ref={menuBox} className={chm.menu} role="group" aria-label={moreLabel} data-chapter-sheet="">
          <p className={chm.title}><b>{entry.number}{entry.number.endsWith(".") ? "" : "."} {entry.title.trim() === "" ? t.chapter.untitled : entry.title}</b></p>
          {options(offNoteId)}
          {info}
          {help}
          {/* App-only fields (Daniel: after a separator at the end); the prototype keeps them as menu items. */}
          <div className={styles.sheet} data-chapter-own="">
            {/* Saved on each change as well: a click outside closes the menu before the field could lose its focus. */}
            <TextArea label={t.chapter.purpose} hint={t.chapter.purposeHint} rows={2} placeholder={t.chapter.purposePlaceholder} key={`p${entry.key}`} defaultValue={purposes[entry.key] ?? ""} maxLength={2000}
              onChange={(e) => setPurposes(withText(purposes, entry.key, e.currentTarget.value))}
              onBlur={() => setMessage(t.chapter.saved)} />
            <TextArea label={t.chapter.note} hint={t.chapter.noteHint} rows={3} key={`n${entry.key}`} defaultValue={notes[entry.key] ?? ""} maxLength={2000}
              onChange={(e) => setNotes(withText(notes, entry.key, e.currentTarget.value))}
              onBlur={() => setMessage(t.chapter.saved)} />
          </div>
          {entry.level === 3 && <p className={styles.muted} role="note" id={levelNoteId}>{chapterLevelLimit}</p>}
          <div className={chm.actions} role="menu" aria-label={moreLabel}
            aria-describedby={[!live && offNoteId, entry.level === 3 && levelNoteId].filter(Boolean).join(" ") || undefined} onKeyDown={onMenuKeyDown}>
            {entry.level === 2 && <button type="button" role="menuitem" className={chm.mi} disabled={!live} onClick={addSub}><span>{t.chapter.addSub}</span></button>}
            <button type="button" role="menuitem" className={chm.mi} disabled={!live} onClick={rename}><span>{t.chapter.rename}</span></button>
            <button type="button" role="menuitem" aria-haspopup="dialog" className={chm.mi} disabled={!live} onClick={() => { setQuestionFor(entry.key); setMenu(false); }}><span>{t.chapterQuestion.label}</span></button>
            {entry.level >= 3
              ? <button type="button" role="menuitem" className={chm.mi} disabled={!live} onClick={() => setLevel(-1)}><span>{t.chapter.raise}</span></button>
              : <button type="button" role="menuitem" className={chm.mi} disabled={!live} onClick={() => setLevel(1)}><span>{t.chapter.lower}</span></button>}
            {entry.level === 1 && appendix !== undefined && <button type="button" role="menuitem" className={chm.mi} disabled={!live} onClick={toggleAppendix}><span>{appendix ? t.chapter.notAppendix : t.chapter.asAppendix}</span></button>}
            <button type="button" role="menuitem" className={chm.mi} disabled={!live} onClick={askMentor}><span>{t.chapter.askMentor}</span></button>
            <button type="button" role="menuitem" className={chm.mi} onClick={() => { showOnlyChapter(editor, entry.key); setMenu(false); }}><span>{t.chapter.onlyThis}</span></button>
            <hr className={chm.sep} />
            <button type="button" role="menuitem" aria-haspopup="dialog" className={`${chm.mi} ${chm.danger}`} disabled={!live} onClick={() => { setConfirm(true); setMenu(false); }}><span>{t.chapter.remove}</span></button>
          </div>
        </div>
      </Popover>
      {/* B103: the student's own deadline of this chapter, kept with the work's plan; empty removes it. Opened from the "rok" chip. */}
      {dueOpen && documentId !== "" && duesApi.state === "ready" ? (
        <Dialog open sheet title={t.chapter.dueSet} onClose={() => setDueOpen(false)} error={dueError || undefined}>
          <div data-chapter-due="">
            <TextField label={t.chapter.dueSet} hint={t.chapter.dueHint} title={t.chapter.dueTitle} type="date" key={`d${entry.key}${due ?? ""}`} defaultValue={due ?? ""}
              min={DUE_DAY_MIN} max={DUE_DAY_MAX} onChange={(e) => { dueDraft.current = { key: entry.key, day: e.currentTarget.value }; setDueError(""); }} />
          </div>
          <Foot cancel={t.chapter.removeNo} onCancel={() => setDueOpen(false)} label={t.chapter.dueSave} icon="Check" disabled={duesApi.busy}
            onPrimary={() => void saveDue(dueDraftFor(dueDraft.current, entry.key) ?? due ?? "")}
            extra={<Quiet disabled={duesApi.busy || due === null} onClick={() => void saveDue("")}>{t.chapter.dueClear}</Quiet>} />
        </Dialog>
      ) : null}
      {/* The deletion question: a dialog of the sample's look; Esc and "Odustani" leave the chapter as it was. */}
      {confirm ? (
        <Dialog open sheet title={t.chapter.remove} onClose={() => setConfirm(false)}>
          <p role="alertdialog" aria-label={t.chapter.remove}>{t.chapter.removeConfirm}</p>
          <Foot cancel={t.chapter.removeNo} onCancel={() => setConfirm(false)} label={t.chapter.removeYes} icon="Check" onPrimary={remove} />
        </Dialog>
      ) : null}
      {questionFor ? <ChapterQuestionDialog workId={workId} chapterId={questionFor} onClose={() => setQuestionFor(null)} /> : null}
      {help}
      <p role="status" className={styles.live}>{message}</p>
    </div>
  );
}

/** The rect the chapter sheet is placed from: its left edge 8 px right of the panel, its top on the row (the Popover puts it 6 px
 *  under `bottom`). Without a panel (null) the row itself. */
export function besideRail(row: { left: number; right: number; top: number; bottom: number }, railRight: number | null) {
  if (railRight === null) return row;
  const edge = railRight + 8;
  const placement = { ...row, left: edge, right: edge, bottom: row.top - 6 };
  // DOMRect's coordinates are prototype getters and are not copied by the spread.
  placement.top = row.top;
  return placement;
}

/** The unsaved deadline typed for `key`; null when none was typed for it (a draft of another chapter does not count). */
export const dueDraftFor = (draft: { key: string; day: string } | null, key: string): string | null => (draft?.key === key ? draft.day : null);
