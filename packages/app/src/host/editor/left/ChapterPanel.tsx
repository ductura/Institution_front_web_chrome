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
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Button, Popover, Select, TextArea, TextField } from "@ductura/ui";

import { createTocStore, EMPTY_TOC, goToHeading, headingPosition, moveChapterInEditor } from "../../../../../editor-core/src/outline/index.ts";
import { useLocalDocumentId, useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { DUE_DAY_MAX, DUE_DAY_MIN, dueDayHr, validDueDay } from "../draft-panel/draft-model";
import { requestPanel } from "../../../../../../src/components/editor/layout-prefs/open-panel.ts";
import { ChapterHelp } from "../assist/ChapterHelp";
import { ChapterLength } from "../chapter-length/ChapterLength";
import { chapterLengthHr as lengthHr } from "../chapter-length/messages.hr";
import { useChapterTargets } from "../chapter-length/use-chapter-targets";
import { askComment } from "../comments/ask-comment";
import { loadNotes, notesKey, openTodos, saveNotes, withPlan, withRole, withTodoAdded, withTodoDone, withTodoRemoved, type NoteStorage, type WorkNotes } from "../assist/work-notes";
import { EMPTY_HELP, helpDocumentOf } from "./chapter-help";
import { onChapterMenuRequest } from "./chapter-menu-event";
import { CHAPTER_STATES, defaultState, parseStates, parseTextMap, parseThread, EMPTY_THREAD, withText, type ChapterState } from "./left-model";
import { leftHr as t } from "./messages.hr";
import { ONLY_CHAPTER_KEY, onlyChapterKey, onlyChapterPlugin, showOnlyChapter } from "./only-chapter";
import { useChapterDues } from "./use-chapter-dues";
import { announceDeviceChange, useDeviceValue, useEditorRead, useWorkSnapshot } from "./use-left";
import styles from "./Left.module.css";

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
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const sheetBox = useRef<HTMLDivElement>(null);
  // What the menu stands beside (the Popover's anchor): the "…" it was asked from, else this sheet.
  const menuAnchor = useRef<HTMLElement | null>(null);
  // The "…" on a chapter row (ED-PROTOTIP-USKLADI) has put the cursor in that chapter; its menu opens beside it.
  useEffect(() => onChapterMenuRequest((anchor) => {
    menuAnchor.current = anchor ?? sheetBox.current;
    setMenu(true);
    setConfirm(false);
  }), []);
  const closeMenu = () => { setMenu(false); setConfirm(false); };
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
  const help = useEditorRead(editor, (i) => helpDocumentOf(i.getJSON()), EMPTY_HELP);
  const [workNotes, setWorkNotes] = useState<WorkNotes>(() => loadNotes(noteStorage(), workId));
  const keepNotes = (next: WorkNotes) => { setWorkNotes(next); if (saveNotes(noteStorage(), workId, next)) announceDeviceChange(notesKey(workId)); };
  // "Prikaži samo ovo poglavlje" lives while this sheet is open; closing it shows the whole work again.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.registerPlugin(onlyChapterPlugin());
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(ONLY_CHAPTER_KEY); };
  }, [editor]);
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
  const citeCount = help.chapters.find((c) => c.id === entry.key)?.cites ?? null;
  const openCount = openTodos(workNotes, entry.key).length;
  const due = duesApi.dues[entry.key] ?? null;
  const dueText = due === null ? null : dueDayHr(due);
  const saveDue = async (day: string) => {
    if (day !== "" && !validDueDay(day)) { setMessage(t.chapter.dueInvalid); return; }
    const done = await duesApi.set(entry.key, day === "" ? null : day);
    dueDraft.current = null;
    setMessage(done === "saved" ? (day === "" ? t.chapter.dueCleared : t.chapter.dueSaved)
      : done === "conflict" ? t.chapter.dueConflict : done === "uncertain" ? t.chapter.dueUncertain
      : done === "signedOut" ? t.chapter.dueSignedOut : t.chapter.dueFailed);
  };

  const move = (direction: "up" | "down") => {
    const canMove = direction === "up" ? toc.canMoveUp : toc.canMoveDown;
    setMessage(canMove && moveChapterInEditor(editor, direction, entry.key) ? t.chapter.moved
      : direction === "up" ? t.chapter.alreadyFirst : t.chapter.alreadyLast);
  };
  const heading = () => (pos === null ? null : editor.state.doc.nodeAt(pos));
  const subtreeEnd = (from: number, level: number) => {
    let end = editor.state.doc.content.size;
    let found = false;
    editor.state.doc.forEach((node, offset) => {
      if (!found && offset > from && node.type.name === "heading" && Number(node.attrs.level) <= level) { end = offset; found = true; }
    });
    return end;
  };
  const setLevel = (delta: number) => {
    const node = heading();
    if (!node || pos === null) return;
    const level = Math.min(3, Math.max(1, Number(node.attrs.level) + delta));
    if (level === node.attrs.level) return;
    editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, level }));
    setMenu(false);
  };
  const addSub = () => {
    const node = heading();
    if (!node || pos === null) return;
    const level = Math.min(3, Number(node.attrs.level) + 1);
    const end = subtreeEnd(pos, Number(node.attrs.level));
    editor.chain().insertContentAt(end, { type: "heading", attrs: { level } }).setTextSelection(end + 1).focus().run();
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
    const node = heading();
    setMenu(false);
    if (!node || pos === null || node.textContent.trim() === "") { setMessage(t.chapter.askMentorUntitled); return; }
    editor.chain().setTextSelection({ from: pos + 1, to: pos + node.nodeSize - 1 }).scrollIntoView().run();
    requestPanel("comments");
    askComment(t.chapter.askMentorDraft(node.textContent.trim()));
  };
  const remove = () => {
    const node = heading();
    if (!node || pos === null) return;
    editor.chain().deleteRange({ from: pos, to: subtreeEnd(pos, Number(node.attrs.level)) }).focus().run();
    setConfirm(false);
    setMenu(false);
  };

  const moreLabel = entry.level >= 2 ? t.chapter.moreLabelSub : t.chapter.moreLabel;
  return (
    <div ref={sheetBox} className={styles.sheet} role="group" aria-label={t.chapter.label}>
      {onlyBanner}
      {/* ED-CIJELI (prototype `.rsheet`: `chOpts`, `chInfo`): words against the goal, the citations, what is still open; the goal and
          the deadline are the server's, and say "nedostupno" when it gives none. Nothing here is made up. */}
      <dl className={styles.facts} data-chapter-facts="" aria-label={t.chapter.info}>
        <div><dt>{t.chapter.info}</dt><dd><ChapterLength words={words} target={targets.get(entry.key)} />
          {citeCount !== null && `, ${t.chapter.cites(citeCount)}`}
          {`, ${openCount > 0 ? t.chapter.open(openCount) : t.chapter.nothingOpen}`}</dd></div>
        <div><dt>{t.chapter.goal}</dt><dd data-unavailable={targets.has(entry.key) ? undefined : ""}>{targets.has(entry.key) ? goalText(targets.get(entry.key)) : t.chapter.goalNone}</dd></div>
        <div><dt>{t.chapter.due}</dt><dd data-unavailable={dueText === null ? "" : undefined}>{dueText ?? (duesApi.state === "loading" ? t.chapter.dueLoading : duesApi.state === "ready" ? t.chapter.dueNone : t.chapter.dueUnavailable)}</dd></div>
      </dl>
      <Popover open={menu} anchor={menuAnchor} label={moreLabel} onClose={closeMenu}>
        <div ref={menuBox} className={styles.menu} role="group" aria-label={moreLabel}>
          <p className={styles.menuTitle}>{entry.title.trim() === "" ? t.chapter.untitled : entry.title}</p>
          <div className={`${styles.row} ${styles.stateRow}`}>
            <Select label={t.chapter.state} title={t.chapter.stateChange} value={state} disabled={!live}
              options={CHAPTER_STATES.map((s) => ({ value: s, label: t.chapter.states[s] }))}
              onChange={(e) => { setStates({ ...states, [entry.key]: e.currentTarget.value as ChapterState }); setMessage(t.chapter.saved); }} />
            <span className={styles.row}>
              <Button tone="quiet" className={styles.mini} disabled={!live} aria-keyshortcuts="Alt+Shift+ArrowUp" onClick={() => move("up")}>↑<span className="sr-only"> {t.chapter.moveUp}</span></Button>
              <Button tone="quiet" className={styles.mini} disabled={!live} aria-keyshortcuts="Alt+Shift+ArrowDown" onClick={() => move("down")}>↓<span className="sr-only"> {t.chapter.moveDown}</span></Button>
            </span>
          </div>
          {/* Saved on each change as well: a click outside closes the menu before the field could lose its focus. */}
          <TextArea label={t.chapter.purpose} hint={t.chapter.purposeHint} rows={2} placeholder={t.chapter.purposePlaceholder} key={`p${entry.key}`} defaultValue={purposes[entry.key] ?? ""} maxLength={2000}
            onChange={(e) => setPurposes(withText(purposes, entry.key, e.currentTarget.value))}
            onBlur={() => setMessage(t.chapter.saved)} />
          <TextArea label={t.chapter.note} hint={t.chapter.noteHint} rows={3} key={`n${entry.key}`} defaultValue={notes[entry.key] ?? ""} maxLength={2000}
            onChange={(e) => setNotes(withText(notes, entry.key, e.currentTarget.value))}
            onBlur={() => setMessage(t.chapter.saved)} />
          {/* B103: the student's own deadline of this chapter, kept with the work's plan; empty removes it. */}
          {documentId !== "" && duesApi.state === "ready" ? (
            <div data-chapter-due="">
              <TextField label={t.chapter.dueSet} hint={t.chapter.dueHint} title={t.chapter.dueTitle} type="date" key={`d${entry.key}${due ?? ""}`} defaultValue={due ?? ""}
                min={DUE_DAY_MIN} max={DUE_DAY_MAX} onChange={(e) => { dueDraft.current = { key: entry.key, day: e.currentTarget.value }; }} />
              <Button tone="quiet" disabled={duesApi.busy} onClick={() => void saveDue(dueDraftFor(dueDraft.current, entry.key) ?? due ?? "")}>{t.chapter.dueSave}</Button>
              <Button tone="quiet" disabled={duesApi.busy || due === null} onClick={() => void saveDue("")}>{t.chapter.dueClear}</Button>
            </div>
          ) : null}
          <Button tone="quiet" disabled={!live || entry.level >= 3} onClick={addSub}>{t.chapter.addSub}</Button>
          <Button tone="quiet" disabled={!live} onClick={rename}>{t.chapter.rename}</Button>
          <Button tone="quiet" disabled={!live || entry.level <= 1} onClick={() => setLevel(-1)}>{t.chapter.raise}</Button>
          <Button tone="quiet" disabled={!live || entry.level >= 3} onClick={() => setLevel(1)}>{t.chapter.lower}</Button>
          <Button tone="quiet" disabled={!live} onClick={askMentor}>{t.chapter.askMentor}</Button>
          <Button tone="quiet" onClick={() => { showOnlyChapter(editor, entry.key); setMenu(false); }}>{t.chapter.onlyThis}</Button>
          {confirm ? (
            <div role="alertdialog" aria-label={t.chapter.remove}>
              <p>{t.chapter.removeConfirm}</p>
              <Button tone="danger" onClick={remove}>{t.chapter.removeYes}</Button>
              <Button tone="quiet" onClick={() => setConfirm(false)}>{t.chapter.removeNo}</Button>
            </div>
          ) : <Button tone="quiet" disabled={!live} onClick={() => setConfirm(true)}>{t.chapter.remove}</Button>}
        </div>
      </Popover>
      <ChapterHelp input={{ chapters: help.chapters, thesis: thread.question, roles: workNotes.roles }} chapterId={entry.key}
        notes={workNotes} editable={live} sourceLabels={help.sourceLabels[entry.key] ?? []}
        onRole={(role) => keepNotes(withRole(workNotes, entry.key, role))}
        onPlan={(text) => keepNotes(withPlan(workNotes, entry.key, text))}
        onTodoAdd={(text) => keepNotes(withTodoAdded(workNotes, entry.key, text, `t${Date.now().toString(36)}`))}
        onTodoDone={(id, done) => keepNotes(withTodoDone(workNotes, entry.key, id, done))}
        onTodoRemove={(id) => keepNotes(withTodoRemoved(workNotes, entry.key, id))}
        onMarkDone={() => { setStates({ ...states, [entry.key]: "done" }); setMessage(t.chapter.saved); }}
        onJump={(id) => { goToHeading(editor, id); }} />
      <p role="status" className={styles.live}>{message}</p>
    </div>
  );
}

/** The unsaved deadline typed for `key`; null when none was typed for it (a draft of another chapter does not count). */
export const dueDraftFor = (draft: { key: string; day: string } | null, key: string): string | null => (draft?.key === key ? draft.day : null);
