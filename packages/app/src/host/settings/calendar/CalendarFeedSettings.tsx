"use client";

import { useEffect, useRef, useState } from "react";

import { Button, Dialog, TextField } from "@ductura/ui";

import { Pane } from "../pane/Pane";
import pane from "../pane/settings.module.css";
import { useRegion } from "../region/use-region";

import { calendarFeedMessages as t } from "./messages.hr";
import { CourseChoice } from "./CourseChoice";
import { calendarFeedPort, type CalendarFeedPort, type FeedCourse, type FeedRead } from "./port";

type Line = { readonly tone: "status" | "alert"; readonly text: string } | null;

const REAL_PORT = calendarFeedPort();

/**
 * STU-KALENDAR-VEZA-WEB: the student's standing ICS link: make it, copy it, replace it or revoke it. The server
 * keeps only a hash of the token, so the address is known to this page only right after it was made.
 */
export function CalendarFeedSettings({ port = REAL_PORT }: { port?: CalendarFeedPort }) {
  const region = useRegion("hr");
  const [read, setRead] = useState<FeedRead | null>(null);
  const [made, setMade] = useState<{ readonly url: string; readonly createdAt: string } | null>(null);
  const [busy, setBusy] = useState<"create" | "revoke" | null>(null);
  // The courses waiting for the confirmation that the old link stops working.
  const [some, setSome] = useState<readonly FeedCourse[] | null>(null);
  const [picking, setPicking] = useState(false);
  const [stale, setStale] = useState(0);
  const [confirm, setConfirm] = useState<"replace" | "revoke" | "courses" | null>(null);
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

  const run = async (action: "create" | "revoke", courses: readonly FeedCourse[] | null = null) => {
    if (running.current) return;
    running.current = true;
    setConfirm(null);
    setBusy(action);
    setLine(null);
    const done = action === "revoke" ? await port.revoke()
      : courses === null ? await port.create() : await port.createForCourses(courses.map((course) => course.id));
    if (done.kind === "created") {
      setMade({ url: done.url, createdAt: done.createdAt });
      setRead({ kind: "ready", state: { active: true, createdAt: done.createdAt } });
      setLine({ tone: "status", text: t.created });
      setPicking(false);
    } else if (done.kind === "revoked") {
      setMade(null);
      setRead({ kind: "ready", state: done.state });
      setLine({ tone: "status", text: t.revoked });
    } else if (done.kind === "notYours") {
      setLine({ tone: "alert", text: t.notYours });
      setStale((n) => n + 1);
    } else if (done.kind === "signedOut") {
      setLine({ tone: "alert", text: t.signedOut });
    } else {
      // The server may have done it and the answer got lost: read what holds now before saying anything more.
      setRead(await port.read());
      setLine({ tone: "alert", text: action === "create" ? t.createFailed : t.revokeFailed });
    }
    setBusy(null);
    running.current = false;
  };

  const copy = async () => {
    if (url === null) return;
    try {
      await navigator.clipboard.writeText(url);
      setLine({ tone: "status", text: t.copied });
    } catch {
      setLine({ tone: "alert", text: t.copyFailed });
    }
  };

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
      <div className={pane.rows}>
        <div className={pane.own}>
          <p>{active ? t.since(region.dateTime(createdAt)) : t.none}</p>
          {active && url === null ? <p data-note="">{t.onlyOnce}</p> : null}
          <div className={pane.acts}>
            <Button type="button" tone={active ? "secondary" : "primary"} busy={busy === "create"} disabled={busy === "revoke"}
              onClick={() => (active ? setConfirm("replace") : void run("create"))}>
              {busy === "create" ? t.creating : active ? t.replace : t.create}
            </Button>
            {active ? (
              <Button type="button" tone="danger" busy={busy === "revoke"} disabled={busy === "create"} onClick={() => setConfirm("revoke")}>
                {busy === "revoke" ? t.revoking : t.revoke}
              </Button>
            ) : null}
          </div>
        </div>
        <CourseChoice port={port} open={picking} stale={stale} disabled={busy !== null}
          onToggle={() => { setPicking((was) => !was); setLine(null); }}
          onCreate={(courses) => {
            if (!active) { void run("create", courses); return; }
            setSome(courses);
            setConfirm("courses");
          }} />
        {url === null ? null : (
          <TextField label={t.address} readOnly value={url} onFocus={(event) => event.currentTarget.select()} />
        )}
      </div>
    );
  }

  return (
    <Pane title={t.heading} hint={t.hint}>
      {body}
      <div className={pane.save}>
        {line === null ? null : <p role={line.tone}>{line.text}</p>}
        {url !== null ? <Button type="button" onClick={() => void copy()}>{t.copy}</Button> : null}
      </div>
      <Dialog
        open={confirm !== null}
        title={confirm === "revoke" ? t.revokeTitle : t.replaceTitle}
        onClose={() => setConfirm(null)}
        actions={
          <>
            <Button type="button" tone="secondary" onClick={() => setConfirm(null)}>{t.cancel}</Button>
            <Button type="button" tone={confirm === "revoke" ? "danger" : "primary"}
              onClick={() => void run(confirm === "revoke" ? "revoke" : "create", confirm === "courses" ? some : null)}>
              {confirm === "revoke" ? t.revoke : t.replace}
            </Button>
          </>
        }
      >
        <p>{confirm === "revoke" ? t.revokeBody
          : confirm === "courses" ? t.replaceSomeBody((some ?? []).map((course) => course.name).join(", ")) : t.replaceBody}</p>
      </Dialog>
    </Pane>
  );
}
