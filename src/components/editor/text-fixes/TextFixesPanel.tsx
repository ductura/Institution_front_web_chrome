"use client";

/**
 * Sitnice and "Riješi redom" of the Pregled card (WEB-1103). Sitnice lists the
 * small writing slips with a fix for each and one for all of them; "Riješi
 * redom" walks the open findings of the review in order. Every change is an
 * editor transaction (see `fixes.ts`); the host can require a checkpoint first.
 */

import { useDeferredValue, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button } from "@ductura/ui";
import { useEditorState, type Editor } from "@tiptap/react";

import type { CommitFix } from "../../../../packages/app/src/host/editor/fix-checkpoint/fix-checkpoint";
import { fixCheckpointHr } from "../../../../packages/app/src/host/editor/fix-checkpoint/messages.hr";
import { jumpTo } from "../review";
import { useChecks } from "../review/use-checks";
import { ignore, readIgnored, splitIgnored, writeIgnored } from "../review/ignored";
import { applyAllFixes, applyFix, scanFixes, type ApplyOutcome, type ChangePart } from "./fixes";
import { textFixesMessagesHr as t } from "./messages.hr";
import { notePosition, scanNotes } from "./notes";
import { fixFor, stepAfter } from "./steps";

export type TextFixesPanelProps = {
  editor: Editor | null;
  commitFix?: CommitFix | undefined;
  /** The work; "nije greška" is kept per work, shared with the Pregled card. */
  documentId: string;
  /** Check ids the institution enabled; null when none were read. */
  enabledCheckIds: readonly string[] | null;
  /** Leads to the block at a position of the document; the host closes the window the panel is in first. */
  onJump: (pos: number) => void;
};

const storage = (): Storage | null => { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } };
const fill = (text: string, n: number, total?: number) => text.replace("{n}", String(n)).replace("{total}", String(total ?? ""));

export function TextFixesPanel({ editor, documentId, enabledCheckIds, onJump, commitFix }: TextFixesPanelProps) {
  const doc = useEditorState({ editor, selector: ({ editor: e }) => (e && !e.isDestroyed ? e.state.doc : null), equalityFn: (a, b) => a === b });
  const scan = useMemo(() => (doc ? scanFixes(doc) : null), [doc]);
  // It reads the whole text again, so typing goes first.
  const settled = useDeferredValue(doc);
  const notes = useMemo(() => (settled ? scanNotes(settled) : []), [settled]);
  // PERF-12B: made in the checks worker; "Riješi redom" walks the findings of its last answer.
  const findings = useChecks(doc, enabledCheckIds, undefined, "sitnice") ?? [];
  const [walking, setWalking] = useState(false);
  const [cur, setCur] = useState<string | null>(null);
  const [seen, setSeen] = useState<string[]>([]);
  const [note, setNote] = useState<string | null>(null);
  // The document right after the last fix made here: "Vrati" undoes it only while the text is still that.
  const [fixed, setFixed] = useState<Editor["state"]["doc"] | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef<symbol | null>(null);
  useLayoutEffect(() => {
    setBusy(false);
    setFixed(null);
    setNote(null);
    return () => { pending.current = null; };
  }, [editor, documentId, commitFix]);
  if (!editor || editor.isDestroyed || !scan) return null;

  // Read at each render and merged at each write: the Pregled card keeps its marks under the same key.
  const open = splitIgnored(findings, readIgnored(storage(), documentId)).open;
  const run = async (outcome: ApplyOutcome, done: string) => {
    if (pending.current) return;
    if (!outcome.ok) { setNote(outcome.reason === "stale" ? t.stale : t.empty); return; }
    const message = done.replace("{n}", String(outcome.count));
    if (!commitFix) {
      editor.view.dispatch(outcome.tr);
      setFixed(editor.state.doc);
      setNote(message);
      return;
    }
    const token = Symbol();
    pending.current = token;
    setBusy(true);
    setNote(null);
    const active = () => pending.current === token && !editor.isDestroyed;
    // The writer temporarily disables editing while it confirms the boundary.
    const current = () => active() && editor.state.doc === outcome.tr.before;
    try {
      const result = await commitFix(outcome.tr, current);
      if (!active()) return;
      if (result.applied) setFixed(outcome.tr.doc);
      setNote(result.message ?? (result.applied ? message : fixCheckpointHr.stopped));
    } catch {
      if (active()) setNote(fixCheckpointHr.stopped);
    } finally {
      if (pending.current === token) { pending.current = null; setBusy(false); }
    }
  };
  const undo = () => {
    // A fix is its own history step (closeHistory), so one undo takes back exactly it.
    const ok = editor.state.doc === fixed && editor.commands.undo();
    setFixed(null);
    setNote(ok ? t.undone : t.undoStale);
  };
  const atCur = cur === null ? -1 : open.findIndex((f) => f.id === cur);
  // The finding shown stays until it is solved or marked; then the walk continues with the one after it.
  const step = !walking ? null : atCur >= 0 ? { finding: open[atCur]!, index: atCur, total: open.length } : stepAfter(open, cur, seen);
  const go = (afterId: string | null) => {
    const next = stepAfter(open, afterId, open.map((f) => f.id));
    setSeen(open.map((f) => f.id));
    setCur(next ? next.finding.id : null);
    if (next) jumpTo(editor, next.finding);
    else setWalking(false);
    setNote(next ? null : t.step.done);
  };
  const stepFix = step ? fixFor(step.finding, scan.fixes) : null;

  return (
    <section aria-label={t.title}>
      <p>{t.intro}</p>
      <p role="status">{scan.fixes.length === 0 ? t.empty : fill(t.count, scan.fixes.length)}</p>
      {scan.fixes.length > 0 && (
        <ul aria-label={t.list}>
          {scan.fixes.map((fix) => (
            <li key={fix.id}>
              <strong>{t.kind[fix.kind]}</strong> {fix.excerpt}{" "}
              <Button tone="quiet" disabled={busy} onClick={() => void run(applyFix(editor.state, scan, fix.id), t.fixedOne)}>{t.fixOne}</Button>
              <BeforeAfter change={fix.change} />
            </li>
          ))}
        </ul>
      )}
      {scan.fixes.length > 1 && <Button disabled={busy} onClick={() => void run(applyAllFixes(editor.state, scan), t.fixedAll)}>{fill(t.fixAll, scan.fixes.length)}</Button>}
      {scan.skippedProvenance > 0 && <p role="status">{fill(t.skipped, scan.skippedProvenance)}</p>}
      {notes.length > 0 && <>
        <h3>{t.notes.title}</h3>
        <ul aria-label={t.notes.title}>
          {notes.map((n) => (
            <li key={n.id}>
              <strong>{t.notes.kind[n.kind]}</strong> {n.excerpt}{" "}
              <Button tone="quiet" onClick={() => { const pos = notePosition(editor.state.doc, n); if (pos === null) setNote(t.stale); else onJump(pos); }}>{t.notes.show}</Button>
            </li>
          ))}
        </ul>
      </>}

      <h3>{t.step.title}</h3>
      {!step && <Button tone="quiet" disabled={open.length === 0} onClick={() => { setWalking(true); go(null); }}>{open.length === 0 ? t.step.none : t.step.start}</Button>}
      {walking && step && (
        <div role="group" aria-label={t.step.title}>
          <p role="status">{fill(t.step.position, step.index + 1, step.total)}: {step.finding.excerpt}</p>
          {stepFix ? (
            <Button disabled={busy} onClick={() => void run(applyFix(editor.state, scan, stepFix.id), t.fixedOne)}>{t.fixOne}</Button>
          ) : <p>{t.step.noFix}</p>}
          <Button tone="quiet" onClick={() => { writeIgnored(storage(), documentId, ignore(readIgnored(storage(), documentId), step.finding.key)); go(step.finding.id); }}>{t.step.notAnError}</Button>
          <Button tone="quiet" onClick={() => go(step.finding.id)}>{t.step.next}</Button>
          <Button tone="quiet" onClick={() => setWalking(false)}>{t.step.stop}</Button>
        </div>
      )}
      {note && <p role="status">{note}</p>}
      {fixed !== null && editor.state.doc === fixed && <Button tone="quiet" disabled={busy} onClick={undo}>{t.undo}</Button>}
    </section>
  );
}

/** A space the slip is about, shown as ␣ and read as "razmak"; a no-break one is ⍽ and "čvrsti razmak". */
function Shown({ text }: { text: string }) {
  if (text === "") return null;
  if (text.trim() !== "") return <>{text}</>;
  if (text === "\u00a0") return <><span aria-hidden="true">⍽</span><span className="visually-hidden">{t.fixedSpace}</span></>;
  return <><span aria-hidden="true">{"␣".repeat(text.length)}</span><span className="visually-hidden">{text.length > 1 ? `${text.length} ${t.space}` : t.space}</span></>;
}

/** "Prije i poslije" of one fix: the words around it with what goes struck out and what comes underlined. */
export function BeforeAfter({ change }: { change: readonly ChangePart[] }) {
  if (change.length === 0) return null;
  const side = (which: "removed" | "added") => change.map((part, i) => (
    part.kind === "same" ? <span key={i}>{part.text}</span>
      : which === "removed" ? (part.removed && <del key={i}><Shown text={part.removed} /></del>)
      : (part.added && <ins key={i}><Shown text={part.added} /></ins>)
  ));
  return (
    <details>
      <summary>{t.beforeAfter}</summary>
      <p><small>{t.before}:</small> <span style={{ whiteSpace: "pre-wrap" }}>{side("removed")}</span></p>
      <p><small>{t.after}:</small> <span style={{ whiteSpace: "pre-wrap" }}>{side("added")}</span></p>
    </details>
  );
}
