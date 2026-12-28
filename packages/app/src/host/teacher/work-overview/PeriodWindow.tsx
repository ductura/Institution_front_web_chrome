"use client";

// The sessions of one period in a window of their own, each a column as in a short work. The arrows go to the periods beside it,
// a number to any session of the work, and the box leaves only the sessions something was put into.
import { useState, type FormEvent, type ReactNode } from "react";
import { Button, Checkbox, Dialog } from "@ductura/ui";

import { duration } from "../n10/model";
import { groupOf, numbersOf, type SessionGroup } from "../../shared/session-groups/groups";
import { rescaled, type Column } from "./columns";
import { overviewMessages as m } from "./messages.hr";
import SessionColumns from "./SessionColumns";
import styles from "./period.module.css";

const PUT = ["paste", "import", "assistant"] as const;
const isPut = (c: Column) => PUT.some((e) => c.events.includes(e));

export default function PeriodWindow({ groups, columns, by, period, onPeriod, chosen, onChoose, onClose, children }: {
  groups: readonly SessionGroup[]; columns: readonly Column[]; by: "words" | "minutes"; period: number; onPeriod: (period: number) => void;
  chosen: number | null; onChoose: (session: number | null) => void; onClose: () => void;
  /** The figures of the chosen session. */
  children?: ReactNode;
}) {
  const [only, setOnly] = useState(false);
  const [number, setNumber] = useState("");
  const [unknown, setUnknown] = useState(false);
  const group = groups[period]!;
  const inside = (g: SessionGroup) => g.sessions.map((i) => columns[i]!).filter((c) => !only || isPut(c));
  const here = inside(group);
  const beside = (step: 1 | -1) => { let i = period + step; while (groups[i] !== undefined && inside(groups[i]!).length === 0) i += step; return groups[i] === undefined ? null : i; };
  const go = (to: number | null, session: number | null = null) => { if (to !== null) { onPeriod(to); onChoose(session); } };
  const find = (event: FormEvent) => {
    event.preventDefault();
    const session = Number(number) - 1, to = Number.isInteger(session) ? groupOf(groups, session) : -1;
    setUnknown(to < 0);
    if (to < 0) return;
    // A session the box would hide is shown all the same: it was asked for by its number.
    if (only && !isPut(columns[session]!)) setOnly(false);
    go(to, session);
  };
  const before = beside(-1), after = beside(1);
  return (
    <Dialog open page sheet title={`${group.label}, ${m.sessionsOfPeriod(group.sessions.length, numbersOf(group))}`} onClose={onClose}>
      <div className={styles.bar}>
        <div className={styles.arrows}>
          <Button tone="quiet" aria-label={m.periodPicker.previous} title={m.periodPicker.previous} disabled={before === null} onClick={() => go(before)}>←</Button>
          <Button tone="quiet" aria-label={m.periodPicker.next} title={m.periodPicker.next} disabled={after === null} onClick={() => go(after)}>→</Button>
        </div>
        <div className={styles.only}><Checkbox label={m.periodPicker.only} checked={only} onChange={() => { setOnly(!only); onChoose(null); }} /></div>
        <form className={styles.find} onSubmit={find}>
          <label>{m.periodPicker.number}<input inputMode="numeric" value={number} aria-invalid={unknown || undefined} aria-describedby={unknown ? "broj-sesije-greska" : undefined} onChange={(e) => { setNumber(e.target.value); setUnknown(false); }} /></label>
          <Button tone="secondary" type="submit">{m.periodPicker.go}</Button>
          {unknown && <span id="broj-sesije-greska" role="alert">{m.periodPicker.unknown(columns.length)}</span>}
        </form>
      </div>
      {here.length === 0 ? <p className={styles.none}>{m.periodPicker.none}</p>
        : <SessionColumns columns={rescaled(here, by)} by={by} total={columns.length} chosen={chosen} onChoose={onChoose} length={duration}>{children}</SessionColumns>}
    </Dialog>
  );
}
