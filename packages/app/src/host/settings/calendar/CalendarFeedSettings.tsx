"use client";

import { useEffect, useRef, useState } from "react";

import { Button, Dialog, TextField } from "@ductura/ui";

import { Pane } from "../pane/Pane";
import pane from "../pane/settings.module.css";
import { useRegion } from "../region/use-region";

import { CalendarAction } from "./CalendarAction";
import { CourseChoice } from "./CourseChoice";
import styles from "./CourseChoice.module.css";
import { calendarFeedPort, type CalendarFeedPort, type FeedCourse, type FeedRead } from "./port";
import { useCalendarWords, type CalendarLine } from "./words";

/** A key, not the words: the language can be changed on the same settings page while the line stands. */
type Line = { readonly tone: "status" | "alert"; readonly key: CalendarLine } | null;

const REAL_PORT = calendarFeedPort();

/** The date in words, in the person's time zone. */
const longDateTime = (at: string, timeZone: string, dates: string) =>
  new Intl.DateTimeFormat(dates, { timeZone, day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(at));

/**
 * STU-KALENDAR-VEZA-WEB: the student's standing ICS link: make it, copy it, replace it or revoke it. The server
 * keeps only a hash of the token, so the address is known to this page only right after it was made.
 */
export function CalendarFeedSettings({ port = REAL_PORT }: { port?: CalendarFeedPort }) {
  const region = useRegion("hr");
  const { words: t, dates } = useCalendarWords();
  const [read, setRead] = useState<FeedRead | null>(null);
  const [made, setMade] = useState<{ readonly url: string; readonly createdAt: string } | null>(null);
  const [busy, setBusy] = useState<"create" | "revoke" | null>(null);
  const [picked, setPicked] = useState<readonly FeedCourse[]>([]);
  const [stale, setStale] = useState(0);
  const [confirm, setConfirm] = useState<"replace" | "revoke" | null>(null);
  const [line, setLine] = useState<Line>(null);
  const [attempt, setAttempt] = useState(0);
  const running = useRef(false);

  useEffect(() => {
    let live = true;
    setRead(null);
    void port.read().then((next) => {
      if (live) setRead(next);
    });
    return () => {
      live = false;
    };
  }, [port, attempt]);

  const state = read?.kind === "ready" ? read.state : null;
  // An address is shown only while the server still names the link it belongs to.
  const url = made !== null && state?.createdAt === made.createdAt ? made.url : null;

  const run = async (action: "create" | "revoke") => {
    if (running.current) return;
    running.current = true;
    setConfirm(null);
    setBusy(action);
    setLine(null);
    const done = action === "revoke" ? await port.revoke()
      : picked.length === 0 ? await port.create() : await port.createForCourses(picked.map((course) => course.id));
    if (done.kind === "created") {
      setMade({ url: done.url, createdAt: done.createdAt });
      setRead({ kind: "ready", state: { active: true, createdAt: done.createdAt } });
      setLine({ tone: "status", key: "created" });
    } else if (done.kind === "revoked") {
      setMade(null);
      setRead({ kind: "ready", state: done.state });
      setLine({ tone: "status", key: "revoked" });
    } else if (done.kind === "notYours") {
      setLine({ tone: "alert", key: "notYours" });
      setStale((n) => n + 1);
    } else if (done.kind === "signedOut") {
      setLine({ tone: "alert", key: "signedOut" });
    } else {
      // The server may have done it and the answer got lost: read what holds now before saying anything more.
      setRead(await port.read());
      setLine({ tone: "alert", key: action === "create" ? "createFailed" : "revokeFailed" });
    }
    setBusy(null);
    running.current = false;
  };

  const copy = async () => {
    if (url === null) return;
    try {
      await navigator.clipboard.writeText(url);
      setLine({ tone: "status", key: "copied" });
    } catch {
      setLine({ tone: "alert", key: "copyFailed" });
    }
  };

  if (t === null) return null;

  let body;
  if (read === null) body = <p role="status">{t.loading}</p>;
  else if (read.kind !== "ready") {
    body = (
      <>
        <p role="alert">{read.kind === "signedOut" ? t.signedOut : read.kind === "denied" ? t.denied : t.unavailable}</p>
        {read.kind === "unavailable" ? <Button type="button" onClick={() => setAttempt((n) => n + 1)}>{t.retry}</Button> : null}
      </>
    );
  } else {
    const { active, createdAt } = read.state;
    body = (
      <>
        <div className={styles.line}>
          <p>
            <strong>{active ? t.since(longDateTime(createdAt, region.region.timeZone, dates)) : t.none}</strong>
            {active && url === null ? <small>{t.onlyOnce}</small> : null}
          </p>
          {active ? (
            <CalendarAction danger disabled={busy !== null} onClick={() => setConfirm("revoke")}>
              {busy === "revoke" ? t.revoking : t.revoke}
            </CalendarAction>
          ) : null}
        </div>
        <CourseChoice words={t} port={port} stale={stale} picked={picked} onPick={setPicked} />
        {picked.length > 100 ? <p className={styles.note} role="alert">{t.coursesTooMany}</p> : null}
        <div className={styles.line}>
          <p className={styles.note}>{active && url === null ? t.replaceBody : ""}</p>
          <CalendarAction arrow disabled={busy !== null || picked.length > 100}
            onClick={() => (active ? setConfirm("replace") : void run("create"))}>
            {busy === "create" ? t.creating : active ? t.replace : t.create}
          </CalendarAction>
        </div>
        {url === null ? null : (
          <>
            <TextField label={t.address} readOnly value={url} onFocus={(event) => event.currentTarget.select()} />
            <div className={styles.line}>
              <CalendarAction onClick={() => void copy()}>{t.copy}</CalendarAction>
            </div>
          </>
        )}
        <details className={styles.howTo}>
          <summary>{t.howTo}</summary>
          <dl>{t.destinations.map(({ name, steps }) => <div key={name}><dt>{name}</dt><dd>{steps}</dd></div>)}</dl>
        </details>
      </>
    );
  }

  return (
    <Pane title={t.heading} hint={t.hint}>
      {body}
      <div className={pane.save}>
        {line === null ? null : <p role={line.tone}>{t[line.key]}</p>}
      </div>
      <Dialog
        open={confirm !== null}
        title={confirm === "revoke" ? t.revokeTitle : t.replaceTitle}
        onClose={() => setConfirm(null)}
        actions={
          <>
            <Button type="button" tone="secondary" onClick={() => setConfirm(null)}>{t.cancel}</Button>
            <Button type="button" tone={confirm === "revoke" ? "danger" : "primary"}
              onClick={() => void run(confirm === "revoke" ? "revoke" : "create")}>
              {confirm === "revoke" ? t.revoke : t.replace}
            </Button>
          </>
        }
      >
        <p>{confirm === "revoke" ? t.revokeBody
          : picked.length === 0 ? t.replaceBody : t.replaceSomeBody(picked.map((course) => course.name).join(", "))}</p>
      </Dialog>
    </Pane>
  );
}
