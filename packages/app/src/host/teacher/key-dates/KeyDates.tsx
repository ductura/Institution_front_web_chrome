"use client";

import { useEffect, useId, useState } from "react";
import { Button } from "@ductura/ui";

import { loadKeyDates, timelineOf, type KeyDatesPort, type KeyDatesView, type TimelineRow } from "./model";
import { keyDatesMessages as text } from "./messages.hr";
import styles from "./KeyDates.module.css";

function Rows({ rows, list }: { rows: readonly TimelineRow[]; list: string }) {
  return (
    <ol data-list={list} className={styles.rows}>
      {rows.map((r) => (
        <li key={`${r.kind}:${r.id}`} data-kind={r.kind}>
          <strong>{r.label}<span className={styles.sr}>: </span></strong><time dateTime={new Date(r.epoch).toISOString()}>{r.when}</time><span className={styles.away}><span className={styles.sr}> (</span>{r.relative}<span className={styles.sr}>)</span></span>
        </li>
      ))}
    </ol>
  );
}

/**
 * The timeline of a mentorship (WEB-1707; M6.11; NF-6 MK-13): the same lines for the mentor and the student.
 * Drawn as one line: what is behind in gold, today as its dot, what is ahead with a mark of its kind.
 * Dates sorted ascending and split at today (Zagreb), each with "za n dana / prije n dana"; nothing counted or timed.
 * `named`: the page names the other person beside it, so the heading shows them only to a screen reader.
 * `now` is for tests.
 */
export default function KeyDates({ mentorshipId, port, title = text.title, named = false, now = Date.now }:
  { mentorshipId: string; port: KeyDatesPort; title?: string; named?: boolean; now?: () => number }) {
  const [view, setView] = useState<KeyDatesView | null>(null);
  const [attempt, setAttempt] = useState(0);
  const id = useId();

  useEffect(() => {
    let active = true;
    setView(null);
    void loadKeyDates(port, mentorshipId).then((next) => { if (active) setView(next); });
    return () => { active = false; };
  }, [mentorshipId, port, attempt]);

  const body = view?.kind === "unavailable"
    ? <><p role="alert">{text.unavailable}</p><Button onClick={() => setAttempt((n) => n + 1)}>{text.retry}</Button></>
    : view === null ? <p role="status" className="note">{text.loading}</p>
    : view.kind === "signedOut" ? <p role="alert">{text.signedOut}</p>
    : view.kind === "ready" ? (() => {
      const line = timelineOf(view.rows, now());
      return (
        <div data-list="key-dates" className={styles.line}>
          <h3 className={styles.sr}>{text.past}</h3>
          {line.past.length === 0 ? <p className={styles.sr}>{text.nothingPast}</p> : <Rows rows={line.past} list="past" />}
          <p data-today="" className={styles.today}><strong>{line.today}</strong></p>
          <h3 className={styles.sr}>{text.ahead}</h3>
          {line.ahead.length === 0 ? <p className={styles.none}>{text.nothingAhead}</p> : <Rows rows={line.ahead} list="ahead" />}
        </div>
      );
    })() : <p className="note">{text.empty}</p>;
  // A failed read is never shown as an empty list.
  return (
    <section data-testid="key-dates" data-state={view?.kind ?? "loading"} aria-labelledby={id} aria-busy={view === null || undefined} className={styles.dates}>
      <h2 id={id} aria-label={named && title.startsWith(text.title) ? title : undefined}>{named && title.startsWith(text.title) ? <span aria-hidden="true">{text.title}</span> : title}</h2>
      {body}
    </section>
  );
}
