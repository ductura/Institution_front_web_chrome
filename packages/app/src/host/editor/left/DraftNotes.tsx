"use client";

import { useState } from "react";
import { Button, TextArea } from "@ductura/ui";

import { DECISION_MAX, DECISIONS_MAX, parseDecisions, parseStrategy, STRATEGY_MAX } from "./draft-notes";
import { draftNotesHr as t } from "./draft-notes.hr";
import styles from "./Left.module.css";
import { useDeviceValue } from "./use-left";

const day = new Intl.DateTimeFormat("hr-HR", { timeZone: "Europe/Zagreb", day: "numeric", month: "numeric", year: "numeric" });

/** OC-332 and EF-170, under "Nit rada": the note on the way of writing and the decision log. */
export function DraftNotes({ workId }: { workId: string }) {
  const [strategy, setStrategy] = useDeviceValue("strategy", workId, parseStrategy, "");
  const [decisions, setDecisions] = useDeviceValue("decisions", workId, parseDecisions, []);
  const [draft, setDraft] = useState("");
  const add = () => {
    setDecisions([{ id: crypto.randomUUID(), text: draft.trim(), at: new Date().toISOString() }, ...decisions]);
    setDraft("");
  };
  return (
    <div className={styles.stack} data-draft-notes="">
      <h3>{t.strategy.title}</h3>
      <TextArea label={t.strategy.label} hint={t.strategy.hint} rows={3} maxLength={STRATEGY_MAX} value={strategy} onChange={(e) => setStrategy(e.target.value)} />
      <h3>{t.log.title}</h3>
      <TextArea label={t.log.label} hint={t.log.hint} rows={2} maxLength={DECISION_MAX} value={draft} onChange={(e) => setDraft(e.target.value)} />
      <Button tone="quiet" disabled={draft.trim() === "" || decisions.length >= DECISIONS_MAX} onClick={add}>{t.log.add}</Button>
      {decisions.length > 0 && (
        <ul className={styles.list}>
          {decisions.map((d) => {
            const date = day.format(new Date(d.at));
            return (
              <li key={d.id} className={styles.item}>
                <span><time dateTime={d.at}>{date}</time> {d.text}</span>
                <Button tone="quiet" aria-label={t.log.remove(date, d.text)} onClick={() => setDecisions(decisions.filter((x) => x.id !== d.id))}>×</Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
