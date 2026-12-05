"use client";

// ED-D-PRIHVATI-b (prototype assist2.js 49-52, 115-116): the first proofreading answer as separate changes
// against the text that was sent. The decisions live only in this view; nothing is saved and nothing is put
// into the work here.
import { useMemo, useState } from "react";

import { assistantChatHr } from "./messages.hr";
import { countOf, decide, decideAll, decidable, proofreadParts, type Decision, type Decisions, type ProofreadEdit } from "./proofread-hunks";
import styles from "./AssistantChat.module.css";

const t = assistantChatHr.proofread;

const stateClass = (d: Decision | undefined) => (d === "accepted" ? styles.hkOk : d === "rejected" ? styles.hkNo : "");

function Change({ edit, decision, readOnly, onDecide }: { edit: ProofreadEdit; decision: Decision | undefined; readOnly: boolean; onDecide: (d: Decision) => void }) {
  return (
    <span className={`${styles.hk} ${stateClass(decision)}`} data-change={edit.id}>
      {edit.remove.trim() ? <del>{edit.remove}</del> : null}
      {edit.insert.trim() ? <ins>{edit.insert}</ins> : null}
      {readOnly ? null : (
        <>
          <button type="button" aria-pressed={decision === "accepted"} title={t.accept} aria-label={t.accept} onClick={() => onDecide("accepted")}>✓</button>
          <button type="button" aria-pressed={decision === "rejected"} title={t.reject} aria-label={t.reject} onClick={() => onDecide("rejected")}>✕</button>
        </>
      )}
    </span>
  );
}

/** Texts too long to compare are shown as the answer alone, as in the prototype. */
export function ProofreadAnswer({ sent, answer, readOnly }: { sent: string; answer: string; readOnly: boolean }) {
  const parts = useMemo(() => proofreadParts(sent, answer), [sent, answer]);
  const [decisions, setDecisions] = useState<Decisions>(new Map());
  if (parts === null) return <>{answer}</>;
  if (decidable(parts).length === 0) {
    return <>{answer}<p className={styles.muted} data-proofread-none>{t.none}</p></>;
  }
  const count = countOf(parts, decisions);
  return (
    <>
      <div className={styles.hkText} data-proofread>
        {parts.map((p, i) => p.kind === "same"
          ? <span key={`s${i}`}>{p.text}</span>
          : <Change key={`e${p.id}`} edit={p} decision={decisions.get(p.id)} readOnly={readOnly} onDecide={(d) => setDecisions((now) => decide(now, p, d))} />)}
      </div>
      {readOnly ? null : (
        <>
          <p className={styles.hkCount} role="status">{t.count(count.total, count.accepted, count.rejected)}</p>
          <div className={styles.row}>
            <button type="button" className={styles.btn} onClick={() => setDecisions(decideAll(parts, "accepted"))}>{t.acceptAll}</button>
            <button type="button" className={styles.btn} onClick={() => setDecisions(decideAll(parts, "rejected"))}>{t.rejectAll}</button>
          </div>
        </>
      )}
    </>
  );
}
