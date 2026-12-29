"use client";

// ED-D-PRIHVATI-b (prototype assist2.js 49-52, 115-116): the first proofreading answer as separate changes
// against the text that was sent. The decisions live only in this view and are not saved; the accepted ones go
// into the work only through `onInsert`, after the student's click.
import { useId, useMemo, useRef, useState } from "react";

import { assistantChatHr } from "./messages.hr";
import { countOf, decide, decideAll, decidable, proofreadParts, type Decision, type Decisions, type ProofreadEdit, type ProofreadPart } from "./proofread-hunks";
import type { InsertOutcome } from "./proofread-insert";
import styles from "./AssistantChat.module.css";

const t = assistantChatHr.proofread;

const stateClass = (d: Decision | undefined) => (d === "accepted" ? styles.hkOk : d === "rejected" ? styles.hkNo : "");

/** A side of a change that is only spaces or line breaks is named, so the change is never shown empty. */
const Side = ({ text }: { text: string }) =>
  /\S/.test(text) ? <>{text}</> : <span className={styles.hkWs}>{text.includes("\n") ? t.lineBreak : t.space}</span>;

/** A side of a change as plain text for a screen reader. */
const named = (text: string) => (/\S/.test(text) ? text : text.includes("\n") ? t.lineBreak : t.space);

/** What a change does, so each ✓ and ✕ says which change it decides (e.g. „Prihvati: lukama → lukama,”). */
const describe = (edit: ProofreadEdit) =>
  edit.remove && edit.insert ? `${named(edit.remove)} → ${named(edit.insert)}`
    : edit.remove ? `${t.removal} ${named(edit.remove)}` : `${t.addition} ${named(edit.insert)}`;

function Change({ edit, decision, readOnly, busy, onDecide }: { edit: ProofreadEdit; decision: Decision | undefined; readOnly: boolean; busy: boolean; onDecide: (d: Decision) => void }) {
  const source = useId();
  return (
    <span className={`${styles.hk} ${stateClass(decision)}`} data-change={edit.id}>
      {edit.remove ? <del><Side text={edit.remove} /></del> : null}
      {edit.insert ? <ins><Side text={edit.insert} /></ins> : null}
      {" "}<span className={styles.muted} id={source} data-proofread-source>({t.source})</span>{" "}
      {readOnly ? null : (
        <>
          <button type="button" disabled={busy} aria-describedby={source} aria-pressed={decision === "accepted"} title={t.accept} aria-label={`${t.accept}: ${describe(edit)}`} onClick={() => onDecide("accepted")}>✓</button>
          <button type="button" disabled={busy} aria-describedby={source} aria-pressed={decision === "rejected"} title={t.reject} aria-label={`${t.reject}: ${describe(edit)}`} onClick={() => onDecide("rejected")}>✕</button>
        </>
      )}
    </span>
  );
}

/** Texts too long to compare are shown as the answer alone, as in the prototype. */
export function ProofreadAnswer({ sent, answer, readOnly, onInsert }: {
  sent: string; answer: string; readOnly: boolean;
  /** Puts the accepted changes into the work; absent (no editor), nothing is offered. */
  onInsert?: (parts: readonly ProofreadPart[], decisions: Decisions) => Promise<{ readonly outcome: InsertOutcome; readonly count: number }>;
}) {
  const parts = useMemo(() => proofreadParts(sent, answer), [sent, answer]);
  const [decisions, setDecisions] = useState<Decisions>(new Map());
  const [done, setDone] = useState<number | null>(null);
  const [note, setNote] = useState<Exclude<InsertOutcome, "inserted"> | null>(null);
  const [busy, setBusy] = useState(false);
  // Before the early returns below: hooks run in the same order on every render.
  const running = useRef(false);
  // A decision and the insert can both arrive before React renders the next frame.
  const selected = useRef(decisions);
  const choose = (next: Decisions) => {
    if (running.current || readOnly || done !== null) return;
    selected.current = next;
    setDecisions(next);
  };
  if (parts === null) return <>{answer}</>;
  if (decidable(parts).length === 0) {
    return <>{answer}<p className={styles.muted} data-proofread-none>{t.none}</p></>;
  }
  const count = countOf(parts, decisions);
  const closed = readOnly || done !== null;
  const insert = async () => {
    if (!onInsert || closed || running.current || !countOf(parts, selected.current).accepted) return;
    running.current = true;
    setBusy(true);
    try {
      const { outcome, count: put } = await onInsert(parts, selected.current);
      setNote(outcome === "inserted" ? null : outcome);
      if (outcome === "inserted") setDone(put);
    } catch {
      setNote("failed");
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return (
    <>
      <div className={styles.hkText} data-proofread>
        {parts.map((p, i) => p.kind === "same"
          ? <span key={`s${i}`}>{p.text}</span>
          : <Change key={`e${p.id}`} edit={p} decision={decisions.get(p.id)} readOnly={closed} busy={busy} onDecide={(d) => choose(decide(selected.current, p, d))} />)}
      </div>
      {readOnly ? null : done !== null ? <p className={styles.muted} role="status" data-proofread-done>{t.inserted(done)}</p> : (
        <>
          <p className={styles.hkCount} role="status">{t.count(count.total, count.accepted, count.rejected)}</p>
          <div className={styles.row}>
            <button type="button" className={styles.btn} disabled={busy} onClick={() => choose(decideAll(parts, "accepted"))}>{t.acceptAll}</button>
            <button type="button" className={styles.btn} disabled={busy} onClick={() => choose(decideAll(parts, "rejected"))}>{t.rejectAll}</button>
            {onInsert ? <button type="button" className={`${styles.btn} ${styles.pri}`} disabled={count.accepted === 0 || busy} aria-busy={busy} data-proofread-insert onClick={() => void insert()}>{t.insert(count.accepted)}</button> : null}
          </div>
          {note === null ? null : note === "nothing"
            ? <p className={styles.muted} role="status" data-proofread-nothing>{t.nothing}</p>
            : <p className={styles.error} role="alert">{note === "failed" ? t.failed : t.changed}</p>}
        </>
      )}
    </>
  );
}
