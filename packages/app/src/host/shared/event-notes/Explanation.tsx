"use client";

// The student's explanation under an item of "Za razgovor" (Ductus#2083): the student writes it, everyone who reads the work reads it.
// An item without one says nothing: that is no fact about the work (PRODUCT §5).
import { useEffect, useId, useRef, useState } from "react";
import { Button, TextArea } from "@ductura/ui";

import { zagrebEpochMs, zagrebWall } from "../../../../../../src/lib/i18n/zagreb";
import type { EventDispute } from "../../../../../../src/client/event-disputes";
import { MAX_EXPLANATION_LENGTH, type EventExplanation } from "../../../../../../src/client/event-explanations";
import { namedEvent, type Named } from "../../../../../../src/client/event-id";
import { contextsOf, lengthOf, type Trail } from "./explanations";
import styles from "./explanation.module.css";
import { eventNotesText as t } from "./messages.hr";
import type { EventNotes, Writing } from "./useEventNotes";

/** About one line of the printed sheet. */
const LINE = 25;
/** About three lines of the narrow card. */
const LONG = 130;
const day = (iso: string): string => {
  const ms = zagrebEpochMs(iso);
  if (ms === null) return "";
  const w = zagrebWall(ms);
  return `${w.day}. ${w.month}.`;
};
/** "Drugo" beside a text says nothing the text does not. */
const contextOf = (row: EventExplanation): string | null => (row.context === "other" && row.text !== null ? null : t.context[row.context]);

function Words({ text }: { text: string }) {
  const [whole, setWhole] = useState(false);
  const long = [...text].length > LONG || text.split("\n").length > 3;
  return <>
    <p className={styles.words} data-cut={(long && !whole) || undefined} dir="auto">{text}</p>
    {long && <button type="button" className={styles.link} aria-expanded={whole} data-print-hide="" onClick={() => setWhole(!whole)}>{whole ? t.shorter : t.whole}</button>}
  </>;
}
const Said = ({ row }: { row: EventExplanation }) => {
  const context = contextOf(row);
  return <>
    <p className={styles.said}><span className="visually-hidden">{t.by}: </span>{context !== null && <b>{context}</b>}<span className={styles.day}>{day(row.createdAt)}</span></p>
    {row.text !== null && <Words text={row.text} />}
  </>;
};
const Told = ({ trail }: { trail: Trail }) => <div className={styles.told} data-explained="">
  <Said row={trail.now} />
  {trail.earlier.length > 0 && <details className={styles.earlier} data-print-hide=""><summary>{t.earlier(trail.earlier.length)}</summary>
    <ul>{trail.earlier.map((row) => <li key={row.id}><Said row={row} /></li>)}</ul></details>}
</div>;

const Amended = ({ row }: { row: EventDispute }) => <div className={styles.told}>
  <p className={styles.said}><b>{row.kind === "dispute" ? t.dispute : t.amendment}</b><span className={styles.day}>{day(row.createdWindow)}</span></p><Words text={row.text} />
</div>;

function Form({ notes, eventId, writing, name }: { notes: EventNotes; eventId: string; writing: Writing; name: string }) {
  const { draft, busy, error } = writing, group = useId(), root = useRef<HTMLFormElement>(null);
  const contexts = contextsOf(eventId), used = lengthOf(draft.text);
  useEffect(() => { root.current?.querySelector<HTMLElement>("input:checked, input, textarea")?.focus(); }, []);
  return (
    <form ref={root} className={styles.form} aria-label={`${t.add}: ${name}`} onSubmit={(e) => { e.preventDefault(); void notes.save(eventId); }}>
      {contexts.length > 1 && <fieldset className={styles.choices} disabled={busy}><legend>{t.from}</legend>
        {contexts.map((c) => <label key={c}><input type="radio" name={group} checked={draft.context === c} onChange={() => notes.write(eventId, { ...draft, context: c })} /><span>{t.context[c]}</span></label>)}
      </fieldset>}
      <TextArea label={draft.context === "other" ? t.textNeeded : t.text} rows={3} value={draft.text} busy={busy} onChange={(e) => notes.write(eventId, { ...draft, text: e.target.value })} />
      {used > MAX_EXPLANATION_LENGTH * 0.8 && <p className={styles.quiet}>{t.counter(used, MAX_EXPLANATION_LENGTH)}</p>}
      {error !== null && <p role="alert" className={styles.error}>{error}</p>}
      <p className={styles.quiet}>{t.seen}</p>
      <div className={styles.actions}><Button type="submit" size="small" busy={busy} busyLabel={t.saving}>{t.save}</Button>
        <Button tone="ghost" size="small" onClick={() => { if (!busy) notes.stop(eventId); }}>{t.cancel}</Button></div>
    </form>
  );
}

export function ItemExplanation({ notes, eventId, name }: { notes: EventNotes; eventId: string; name: string }) {
  const trail = notes.trails.get(eventId), writing = notes.writing(eventId), open = notes.canWrite && writing?.open === true;
  const button = useRef<HTMLButtonElement>(null), was = useRef(open), mine = useRef(false);
  // The keyboard goes back to the button that opened the form, only in the list where it was opened.
  useEffect(() => { if (was.current && !open && mine.current) { button.current?.focus(); mine.current = false; } was.current = open; }, [open]);
  const amended = notes.amendments.filter((a) => a.eventId === eventId);
  if (trail === undefined && amended.length === 0 && !notes.canWrite) return null;
  return (
    <div className={styles.item}>
      {trail !== undefined && <Told trail={trail} />}
      {amended.length > 0 && <div className={styles.amended} data-print-hide="">{amended.map((a) => <Amended key={a.id} row={a} />)}</div>}
      {open && <Form notes={notes} eventId={eventId} writing={writing} name={name} />}
      {notes.canWrite && !open && <button ref={button} type="button" className={styles.link} data-print-hide="" aria-label={`${trail === undefined ? t.add : t.change}: ${name}`}
        onClick={() => { mine.current = true; notes.start(eventId); }}>{trail === undefined ? t.add : t.change}</button>}
      {notes.canWrite && <p role="status" className="visually-hidden">{writing?.saved ? t.saved : ""}</p>}
    </div>
  );
}

/** What stands beside no item of the list: it is shown as it is and never tied to an item by a guess. */
export function Apart({ notes, listed, detailsUnread, nameOf }: { notes: EventNotes; listed: readonly string[]; detailsUnread: boolean; nameOf: (event: Named) => string }) {
  const here = new Set(listed);
  const trails = [...notes.trails].filter(([eventId]) => !here.has(eventId));
  const amendments = notes.amendments.filter((a) => !here.has(a.eventId)), beside = notes.amendments.length - amendments.length;
  const count = trails.length + amendments.length;
  const name = (eventId: string) => { const event = namedEvent(eventId); return <p className={styles.quiet}>{event === null ? t.oldPlace : nameOf(event)}</p>; };
  const missing = detailsUnread && trails.some(([eventId]) => /^(?:import|ai-transfer)\//.test(eventId));
  const cut = [...notes.trails.values()].some(({ now }) => (now.text?.length ?? 0) > LINE || now.text?.includes("\n") === true);
  return <>
    {(notes.unread || notes.amendmentsUnread) && <p className={styles.quiet} role="status">{[notes.unread && t.unread, notes.amendmentsUnread && t.amendmentsUnread].filter(Boolean).join(" ")}{" "}
      <button type="button" className={styles.link} data-print-hide="" onClick={notes.retry}>{t.retry}</button></p>}
    {count > 0 && <details className={styles.apart} data-print-hide=""><summary>{t.apart(count)}</summary>
      {missing && <p className={styles.quiet}>{t.apartDetails}</p>}
      <ul>
        {trails.map(([eventId, trail]) => <li key={eventId}>{name(eventId)}<Told trail={trail} /></li>)}
        {amendments.map((a) => <li key={a.id}>{name(a.eventId)}<Amended row={a} /></li>)}
      </ul></details>}
    {(count > 0 || beside > 0 || cut) && <p className={`${styles.quiet} ${styles.onPaper}`}>{[cut && t.cut, count > 0 && t.onPaper(count), beside > 0 && t.amendedOnPaper(beside)].filter(Boolean).join(" ")}</p>}
  </>;
}
