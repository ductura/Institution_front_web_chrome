"use client";

import { ObjectionFilter } from "./ObjectionFilter";
import { useEffect, useState, type ReactNode } from "react";
import { LinkArrow, Select } from "@ductura/ui";

import { appHref } from "../../../../../../../src/components/shell/nav";
import { useHost } from "../../../context";
import { todayMessages as text } from "./messages.hr";
import type { TodayPort, TodayRead } from "./port";
import styles from "./today.module.css";

const SHOWN = 5;
const LONG_WAIT_DAYS = 14;
const zagreb = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("hr-HR", { timeZone: "Europe/Zagreb", ...options });
const dayAndMonth = (iso: string) => zagreb({ day: "numeric", month: "long" }).format(new Date(iso));
const dayOfMonth = (iso: string) => zagreb({ day: "numeric" }).format(new Date(iso)).replace(".", "");
const todayLine = () => {
  const line = zagreb({ weekday: "long", day: "numeric", month: "long" }).format(new Date());
  return line.charAt(0).toLocaleUpperCase("hr") + line.slice(1);
};

function Group({ title, items }: { title: string; items: readonly ReactNode[] }) {
  if (items.length === 0) return null;
  return (
    <section aria-label={title}>
      <h3>{title} <span className={styles.count}>{items.length}</span></h3>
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

function Row({ id, main, facts, since, href, action }: {
  id: string; main: string; facts: string; since?: string | null; href: string; action: string;
}) {
  const days = since ? Math.floor((Date.now() - Date.parse(since)) / 86_400_000) : null;
  return (
    <li key={id} className={styles.row}>
      <span><strong>{main}</strong><span className={styles.sub} title={facts}>{facts}</span></span>
      <span className={styles.wait} data-long={days !== null && days >= LONG_WAIT_DAYS ? "" : undefined}>{days === null ? "" : text.waits(days)}</span>
      <a href={href} aria-label={`${action}: ${main}`}>{action}<LinkArrow /></a>
    </li>
  );
}

/** NTE-PLO-1: what waits for the teacher today, oldest first, each row with its own way to the task. */
export default function Today({ port }: { port: TodayPort }) {
  const { base } = useHost();
  const [read, setRead] = useState<TodayRead | null>(null);
  const [course, choose] = useState("");
  const [timing, filter] = useState("");
  const [grade, setGrade] = useState("");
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
  let headline: string = text.title;
  if (read === null) body = <p className="note" role="status">{text.loading}</p>;
  else if (read.kind === "signedOut") return null; // the page itself leads to sign-in
  else if (read.kind === "unavailable") body = failed(text.unavailable);
  else {
    const { works, requests, mentorships, questions, upcoming, courses, missing, partial } = read;
    const matching = works.filter(w => (!course || course === (w.courseId ?? w.course))
      && (!grade || (w.gradeDraft !== undefined && grade === (w.gradeDraft ? "draft" : "new")))
      && (!timing || timing === (w.late === null ? "unknown" : w.late ? "late" : "onTime")));
    const waiting = works.length + requests.length + mentorships.length + questions.length;
    // With a part missing the number would be too small, so it is not said.
    if (!partial && waiting > 0) headline = text.headline(waiting);
    body = (
      <div className={styles.columns}>
        <div className={styles.main}>
          {partial && failed(text.partial)}
          {waiting === 0 && !partial && <p className="note" data-testid="today-empty">{text.empty}</p>}
          {works.length > 0 && <div className={styles.workFilters}>
            <Select label="Kolegij za ocjenjivanje" placeholder="Svi kolegiji" value={course} onChange={e => choose(e.target.value)}
              options={[...new Map(works.map(w => [w.courseId ?? w.course, w.course] as const))].map(([value,label]) => ({value,label}))} />
            <Select label="Rok predaje" placeholder="Svi rokovi" value={timing} onChange={e => filter(e.target.value)}
              options={[{value:"onTime",label:"U roku"},{value:"late",label:"Nakon roka"},{value:"unknown",label:"Nema podatka"}]} />
            {works.some(w => w.gradeDraft !== undefined) && <Select label="Stanje ocjenjivanja" value={grade} onChange={e => setGrade(e.target.value)}
              placeholder="Sva stanja" options={[{value:"new",label:"Bez ocjene"},{value:"draft",label:"Nacrt ocjene"}]} />}
          </div>}
          {works.length > 0 && !matching.length && <p role="status">Nema radova za odabrane filtre.</p>}
          <Group title={text.toGrade} items={matching.map((w) => (
            <Row key={w.documentId} id={w.documentId} main={w.name ?? text.noName} since={w.requestedMinute}
              facts={[w.assignment,w.late && text.late,w.gradeDraft && "Nacrt ocjene"].filter(Boolean).join(", ")}
              href={appHref(base, `/nastavnik/rad/${encodeURIComponent(w.documentId)}`)} action={text.open} />
          ))} />
          <Group title={text.requests} items={requests.map((r) => (
            <Row key={r.id} id={r.id} main={r.name ?? text.noName} since={r.createdAt}
              facts={`${text.until(dayAndMonth(r.proposedAt))}, ${r.assignment}`}
              href={appHref(base, `/nastavnik/zadatak/${encodeURIComponent(r.assignmentId)}/produljenje`)} action={text.decide} />
          ))} />
          <Group title={text.mentorships} items={mentorships.map((m) => (
            <Row key={m.id} id={m.id} main={m.name ?? text.noName} since={m.requestedAt} facts=""
              href={appHref(base, "/nastavnik/radovi-uz-mentora")} action={text.decide} />
          ))} />
          <Group title={text.questions} items={questions.map((q) => (
            <Row key={(q.work ? "work:" : "chat:") + q.id} id={q.id} since={q.since ?? null} main={q.title ?? text.conversation} facts={q.work ? "Pitanje uz rad" : text.unread(q.unread)}
              href={appHref(base, q.work ? `/nastavnik/rad/${encodeURIComponent(q.id)}` : `/poruke/${encodeURIComponent(q.id)}`)} action={text.answer} />
          ))} />
          {missing.length > 0 && (
            <section aria-label={text.missing}>
              <h3>{text.missing}</h3>
              <ul className={styles.rows}>{missing.map((m) => (
                <li key={m.assignmentId} data-testid="today-missing">
                  <div className={styles.row}>
                    <span><strong>{m.assignment}</strong><span className={styles.sub}>{`${m.course}, ${text.missingCount(m.names.length)}`}</span></span>
                    <span />
                    <a href={appHref(base, `/nastavnik/zadatak/${encodeURIComponent(m.assignmentId)}`)} aria-label={`${text.openTask}: ${m.assignment}`}>{text.openTask}<LinkArrow /></a>
                  </div>
                  {m.names.some((n) => n !== null) && (
                    <details><summary>{text.missingNames}</summary><ul>{m.names.map((n, i) => <li key={i}>{n ?? text.noName}</li>)}</ul></details>
                  )}
                </li>
              ))}</ul>
              <p className={styles.sub}>{text.missingNote}</p>
            </section>
          )}
        </div>
        {(upcoming.length > 0 || courses.length > 0) && (
          <div className={styles.aside}>
            {upcoming.length > 0 && (
              <section aria-label={text.upcoming}>
                <h3>{text.upcoming}</h3>
                <ul className={styles.rows}>{upcoming.map((u) => (
                  <li key={u.id} className={styles.soon}>
                    <span aria-hidden="true" className={styles.day}>{dayOfMonth(u.dueAt)}</span>
                    <span>{u.title}<span className={styles.sub}>{`${u.course}, ${dayAndMonth(u.dueAt)}`}</span></span>
                  </li>
                ))}</ul>
              </section>
            )}
            {courses.length > 0 && (
              <section aria-label={text.courses}>
                <h3>{text.courses}</h3>
                <ul className={styles.rows}>{courses.map((c) => (
                  <li key={c.id} className={styles.course}><span>{c.name}</span><span className={styles.sub}>{text.handedIn(c.submitted, c.total)}</span></li>
                ))}</ul>
              </section>
            )}
          </div>
        )}
      </div>
    );
  }
  return (
    <section className={styles.today} aria-label={text.title} data-testid="today">
      <div>
        <p className={styles.sub}>{todayLine()}</p>
        <h2 className={styles.headline}>{headline}</h2>
      </div>
      {body}
      {read?.kind === "ready" && !!read.tasks?.length && <ObjectionFilter tasks={read.tasks} />}
    </section>
  );
}
