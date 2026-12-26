"use client";

import { useEffect, useState, type ReactNode } from "react";
import { LinkArrow } from "@ductura/ui";

import { appHref } from "../../../../../../../src/components/shell/nav";
import { useHost } from "../../../context";
import { momentHr } from "../../n12/model";
import { todayMessages as text } from "./messages.hr";
import type { TodayPort, TodayRead } from "./port";
import styles from "./today.module.css";

const SHOWN = 5;

function Group({ title, note, items }: { title: string; note?: string; items: readonly ReactNode[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-label={title}>
      <h3>{title} ({items.length})</h3>
      {note && <p className="meta">{note}</p>}
      <ul className={styles.rows}>{items.slice(0, SHOWN)}</ul>
      {items.length > SHOWN && (
        <details>
          <summary>{text.more(items.length - SHOWN)}</summary>
          <ul className={styles.rows}>{items.slice(SHOWN)}</ul>
        </details>
      )}
    </section>
  );
}

function Row({ id, main, facts, href, action }: { id: string; main: string; facts: readonly string[]; href: string; action: string }) {
  return (
    <li key={id} className={styles.row}>
      <span><strong>{main}</strong><span className="meta" title={facts.join(", ")}>{facts.join(", ")}</span></span>
      <a href={href} aria-label={`${action}: ${main}`}>{action}<LinkArrow /></a>
    </li>
  );
}

/** NTE-PLO-1: what waits for the teacher today, oldest first, each row with its own way to the task. */
export default function Today({ port }: { port: TodayPort }) {
  const { base } = useHost();
  const [read, setRead] = useState<TodayRead | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setRead(null);
    void port.read().catch((): TodayRead => ({ kind: "unavailable" })).then((next) => { if (live) setRead(next); });
    return () => { live = false; };
  }, [port, attempt]);

  // The way to read again is a text action on the line of the message it belongs to.
  const failed = (message: string) => (
    <div className={styles.failed}>
      <p className="note" role="alert">{message}</p>
      <button type="button" className={styles.retry} onClick={() => setAttempt((n) => n + 1)}>{text.retry}<LinkArrow /></button>
    </div>
  );
  let body: ReactNode;
  if (read === null) body = <p className="note" role="status">{text.loading}</p>;
  else if (read.kind === "signedOut") return null; // the page itself leads to sign-in
  else if (read.kind === "unavailable") body = failed(text.unavailable);
  else {
    const { works, requests, mentorships, questions, partial } = read;
    const late = works.filter((w) => w.late === true).length;
    const none = works.length + requests.length + mentorships.length + questions.length === 0;
    body = (
      <>
        {partial && failed(text.partial)}
        {none && !partial && <p className="note" data-testid="today-empty">{text.empty}</p>}
        <Group title={text.toGrade} note={late > 0 ? text.lateCount(late) : undefined} items={works.map((w) => (
          <Row key={w.documentId} id={w.documentId} main={w.name ?? text.noName}
            facts={[...(w.late ? [text.late] : []), w.assignment, w.course, ...(w.requestedMinute ? [text.submitted(momentHr(w.requestedMinute))] : [])]}
            href={appHref(base, `/nastavnik/rad/${encodeURIComponent(w.documentId)}`)} action={text.open} />
        ))} />
        <Group title={text.requests} items={requests.map((r) => (
          <Row key={r.id} id={r.id} main={r.name ?? text.noName}
            facts={[r.assignment, text.until(momentHr(r.proposedAt)), text.asked(momentHr(r.createdAt))]}
            href={appHref(base, `/nastavnik/zadatak/${encodeURIComponent(r.assignmentId)}/produljenje`)} action={text.decide} />
        ))} />
        <Group title={text.mentorships} items={mentorships.map((m) => (
          <Row key={m.id} id={m.id} main={m.name ?? text.noName} facts={[text.asked(momentHr(m.requestedAt))]}
            href={appHref(base, "/nastavnik/radovi-uz-mentora")} action={text.decide} />
        ))} />
        <Group title={text.questions} items={questions.map((q) => (
          <Row key={q.id} id={q.id} main={q.title ?? text.conversation} facts={[text.unread(q.unread)]}
            href={appHref(base, `/poruke/${encodeURIComponent(q.id)}`)} action={text.answer} />
        ))} />
      </>
    );
  }
  return (
    <section className={styles.today} aria-label={text.title} data-testid="today">
      <h2>{text.title}</h2>
      {body}
    </section>
  );
}
