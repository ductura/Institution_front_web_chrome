"use client";

import { useEffect, useState } from "react";

import { OglButton, OglCheck, OglField, OglFoot, OglModal, OglNote } from "@/components/editor/ogl-modal/OglModal";
import { firstField } from "@/components/editor/ogl-modal/first-field";
import { dialogOffered, requestDialog, useDialogRequest } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { requestFocusMode } from "../../../../../../src/components/editor/layout-prefs/focus-mode.ts";
import { useLocalEditorIfAny, useLocalWordsIfAny } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { useScopeNote, useSelectionWords } from "../../../../../../src/components/editor/stats-note.ts";
import { withSelfNote } from "../assist";
import { selectedLabel } from "../status/status-model";
import { copyText, type CopyResult } from "../ogl-alati/copy-text";
import { docParts } from "../ogl-alati/doc-parts";
import { LengthGoalLine } from "../ogl-alati/LengthGoalLine";
import { oglAlatiHr } from "../ogl-alati/messages.hr";
import { countWorkWords, mainBlocks } from "../ogl-alati/word-count";
import { useWritingNotes } from "../left/LeftSectionsHost";
import { useWorkSnapshot } from "../left/use-left";
import { chapterLengthHr } from "../chapter-length/messages.hr";
import { chapterStats } from "./chapter-stats";
import { dialogsBHr as t } from "./messages.hr";
import styles from "./DialogsB.module.css";
import { OglLead, OglRow } from "../ogl-naredbe-b/OglRow";
import { clock, pageEstimate, readingMinutes } from "./open";

const nf = new Intl.NumberFormat("hr-HR");
const units = new Intl.NumberFormat("hr-HR", { maximumFractionDigits: 2 });
// Cut, not rounded, so this line agrees with the faculty goal below it and never shows a goal as met early.
const extent = (n: number) => n > 0 && n < 0.01 ? t.stats.fraction : units.format(Math.floor(n * 100 + 1e-9) / 100);


/** Prototype tools.js `stats`: the words in a box with the characters, minutes and pages under it, then a row per chapter. */
export function StatsDialog({ open, onClose, assignmentId = null }: { open: boolean; onClose: () => void; assignmentId?: string | null }) {
  const snapshot = useWorkSnapshot();
  // An open dialog with a live editor always counts its own scope below.
  const fallbackWords = useLocalWordsIfAny() ?? 0;
  const editor = useLocalEditorIfAny();
  // ED-OGL-7: one counting rule (ogl-alati/word-count), only while the dialog is open.
  const parts = open && editor && !editor.isDestroyed ? docParts(editor.getJSON()) : null;
  const main = parts ? docParts({ content: mainBlocks(parts.blocks) }) : null;
  const counted = main ? countWorkWords(main.blocks, main.footnotes) : null;
  const breakdown = parts && snapshot.headings.length ? chapterStats(parts.blocks) : null;
  const words = counted?.words ?? fallbackWords;
  const characters = counted?.chars ?? 0;
  // The sample's status bar carries neither the assignment's scope nor the selection; the window says them (stats-note).
  const scope = useScopeNote();
  const selected = useSelectionWords();
  const [copied, setCopied] = useState<CopyResult | null>(null);
  const statement = counted ? oglAlatiHr.statement.text(nf.format(words), nf.format(characters)) : null;
  const go = (pos: number) => {
    onClose();
    if (!editor || editor.isDestroyed) return;
    editor.chain().setTextSelection(Math.min(pos + 1, editor.state.doc.content.size)).scrollIntoView().focus().run();
  };
  if (!open) return null;
  return (
    <OglModal title={t.stats.title} onClose={onClose}>
      <OglLead title={chapterLengthHr.words(words)}>
        {t.stats.summary(nf.format(characters), readingMinutes(words), pageEstimate(words))}
        {counted && <><br />{t.stats.units(nf.format(counted.compactChars), extent(counted.cards), extent(counted.authorSheets))}</>}
        {counted && assignmentId !== null && <LengthGoalLine assignmentId={assignmentId} chars={characters} />}
        {scope === null ? null : <><br />{scope}</>}
        {selectedLabel(selected) === null ? null : <><br />{selectedLabel(selected)}</>}
      </OglLead>
      <OglNote>{t.stats.note}</OglNote>
      {statement !== null && (
        <OglButton kind="soft" icon="Copy" onClick={() => { void copyText("", statement).then(setCopied); }}>{oglAlatiHr.statement.copy}</OglButton>
      )}
      {copied?.kind === "copied" && copied.text === statement && <OglNote><span role="status">{oglAlatiHr.statement.copied}</span></OglNote>}
      {copied?.kind === "manual" && copied.text === statement && (
        <OglField name={oglAlatiHr.statement.manual}>
          <textarea rows={4} readOnly value={copied.text} onFocus={(e) => e.currentTarget.select()} />
        </OglField>
      )}
      {breakdown && breakdown.before > 0 && <OglRow icon="FileText" title={t.stats.before}
        small={chapterLengthHr.words(breakdown.before)} onClick={() => go(0)} />}
      {snapshot.headings.map((h, i) => (
        <OglRow key={h.id ?? i} icon="FileText" title={`${h.number} ${h.title}`.trim() || t.stats.unnamed}
          small={chapterLengthHr.words(breakdown?.chapters[i] ?? snapshot.words[i] ?? 0)} onClick={() => go(h.pos)} />
      ))}
      {dialogOffered("rules") && <OglRow icon="GraduationCap" title={t.stats.rules} onClick={() => { onClose(); requestDialog("rules"); }} />}
    </OglModal>
  );
}

/** Prototype tools.js `notes`: the student's private whole-work note. "Uz poglavlje" is the chapter's purpose in "Nacrt rada" (on the server). */
export function NotesDialog({ open, workId, onClose }: { open: boolean; workId: string; onClose: () => void }) {
  const [notes, change] = useWritingNotes(workId);
  const [text, setText] = useState(notes.selfNote);
  useEffect(() => { if (open) setText(notes.selfNote); }, [open, notes.selfNote]);
  if (!open) return null;
  return (
    <OglModal title={t.notes.title} onClose={onClose} initialFocus={firstField}>
      <OglNote>{t.notes.note}</OglNote>
      <OglField name={t.notes.whole}>
        <textarea rows={4} value={text} maxLength={2000} onChange={(e) => setText(e.currentTarget.value)} />
      </OglField>
      <OglFoot>
        <OglButton kind="quiet" onClick={onClose}>{t.notes.cancel}</OglButton>
        <OglButton kind="primary" icon="Check" onClick={() => { change((n) => withSelfNote(n, text)); onClose(); }}>{t.notes.save}</OglButton>
      </OglFoot>
    </OglModal>
  );
}

/** Prototype `timerDialog`: minutes and "Sakrij panele"; the countdown lives in memory only. */
export function TimerDialog({ open, running, left, onStart, onStop, onClose }: {
  open: boolean; running: boolean; left: number; onStart: (minutes: number, hide: boolean) => void; onStop: () => void; onClose: () => void;
}) {
  const [minutes, setMinutes] = useState(25);
  const [hide, setHide] = useState(true);
  if (!open) return null;
  // ED-OGL-7: the sample's `timerDialog` (tools.js:139): running = h2#timeLeft + soft "Zaustavi" (Square); else the minutes field,
  // the "Sakrij panele za pisanje" check and a footer with a primary "Pokreni" (Play).
  return (
    <OglModal title={t.timer.title} onClose={onClose}>
      {running ? (
        <>
          <h2 id="timeLeft">{clock(left)}</h2>
          <OglButton kind="soft" icon="Square" onClick={() => { onStop(); onClose(); }}>{t.timer.stop}</OglButton>
        </>
      ) : (
        <>
          <OglField name={t.timer.minutes}>
            <input type="number" min={1} max={240} value={minutes} onChange={(e) => setMinutes(Number(e.currentTarget.value))} />
          </OglField>
          <OglCheck label={t.timer.hidePanels} checked={hide} onChange={() => setHide(!hide)} />
          <OglFoot>
            <OglButton kind="primary" icon="Play" onClick={() => { onStart(Math.min(240, Math.max(1, minutes || 25)), hide); onClose(); }}>{t.timer.start}</OglButton>
          </OglFoot>
        </>
      )}
    </OglModal>
  );
}

export function DialogsBHost({ workId }: { workId: string }) {
  const [stats, setStats] = useState(false);
  const [notes, setNotes] = useState(false);
  const [timer, setTimer] = useState(false);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [left, setLeft] = useState(0);
  const [focused, setFocused] = useState(false);
  const [done, setDone] = useState(false);
  useDialogRequest("stats", () => setStats(true));
  useDialogRequest("notes", () => setNotes(true));
  useDialogRequest("timer", () => setTimer(true));
  useEffect(() => {
    if (deadline === null) return undefined;
    const tick = () => {
      const s = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) { setDeadline(null); setDone(true); if (focused) { requestFocusMode(document, false); setFocused(false); } }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [deadline, focused]);
  // Sample `timerDialog`: the remaining time stands in the tab title while the countdown runs.
  useEffect(() => {
    if (deadline === null) return undefined;
    const before = document.title;
    document.title = `${clock(left)} ${before}`;
    return () => { document.title = before; };
  }, [deadline, left]);
  const stop = () => { setDeadline(null); if (focused) { requestFocusMode(document, false); setFocused(false); } };
  return (
    <>
      <StatsDialog open={stats} assignmentId={workId} onClose={() => setStats(false)} />
      <NotesDialog open={notes} workId={workId} onClose={() => setNotes(false)} />
      <TimerDialog open={timer} running={deadline !== null} left={left} onClose={() => setTimer(false)} onStop={stop}
        onStart={(minutes, hide) => { setDone(false); setDeadline(Date.now() + minutes * 60000); if (hide) { requestFocusMode(); setFocused(true); } }} />
      {deadline !== null && <button type="button" className={styles.chip} aria-label={t.timer.chip} onClick={() => setTimer(true)}>{clock(left)}</button>}
      {done && <div role="status" className={styles.chip}>{t.timer.done}<button type="button" className={styles.dismiss} aria-label={t.timer.dismiss} onClick={() => setDone(false)}>×</button></div>}
    </>
  );
}
