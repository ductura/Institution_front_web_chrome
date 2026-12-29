"use client";

import { useEffect, useRef, useState } from "react";
import { createApi } from "@/client/api";
import { messagesHr } from "@/lib/i18n/messages.hr";
import type { ReplaySession } from "@/client/replay";
import { zagrebLocalMinute } from "@/lib/i18n/zagreb";
import { repeatedHour } from "./days";
import { dayHeading, OpeningTime, readerLabel } from "./AccessLogView";
import { readAccessLogPage, type AccessLogCursor, type AccessLogRead } from "./read";
import { studentHostHr } from "../i18n/messages.hr";
import { replayAccessDays } from "./replayAccess";
import styles from "./ReplayOpenings.module.css";

const t = studentHostHr.accessLog;
type Props = { documentId: string; sessions: readonly ReplaySession[]; current: () => boolean };

function sessionClock(at: string): string {
  const clock = zagrebLocalMinute(at).slice(11);
  const season = repeatedHour(Date.parse(at));
  return season ? `${clock} ${t[season]}` : clock;
}

export function ReplayOpenings(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <details className={styles.log} onToggle={event => setOpen(event.currentTarget.open)}>
      <summary>{t.alongside}</summary>
      {open && <Page key={props.documentId} {...props} />}
    </details>
  );
}

function Page({ documentId, sessions, current }: Props) {
  const [request, setRequest] = useState<{ cursor: AccessLogCursor | null }>({ cursor: null });
  const [log, setLog] = useState<AccessLogRead | null>(null);
  const top = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    let live = true;
    if (current()) {
      void readAccessLogPage(createApi(), documentId, request.cursor)
        .catch((): AccessLogRead => ({ kind: "unavailable" }))
        .then(result => { if (live && current()) setLog(result); });
    }
    return () => { live = false; };
  }, [documentId, current, request]);

  function load(cursor: AccessLogCursor | null) {
    setLog(null);
    setRequest({ cursor });
    top.current?.focus();
  }

  const days = log && replayAccessDays(documentId, sessions, { documentId, log });
  return (
    <>
      <p tabIndex={-1} ref={top}>{t.note} {t.scope}</p>
      {log === null ? <p role="status">{t.loading}</p>
        : log.kind === "signedOut" ? <p role="alert">{messagesHr.replay.signedOut}</p>
        : days === null ? <><p role="alert">{t.unavailable}</p><button type="button" onClick={() => load(request.cursor)}>{t.retry}</button></>
        : days.length === 0 ? <p role="status">{request.cursor ? t.noOlder : t.empty}</p>
        : days.map(day => (
          <section key={day.key}>
            <h2>{dayHeading(day)}</h2>
            {day.starts.length > 0 && <ul className={styles.starts}>
              {day.starts.map(s => <li key={s.number}>{t.start.replace("{n}", String(s.number))} <time dateTime={s.startedAt}>{sessionClock(s.startedAt)}</time></li>)}
            </ul>}
            <ul className={styles.rows}>
              {day.entries.map(row => (
                <li key={row.id}>
                  <OpeningTime row={row} />
                  {readerLabel(row)}
                  <span>{t.surfaces[row.surface]}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      {log?.kind === "ok" && log.next && <button type="button" onClick={() => load(log.next)}>{t.older}</button>}
      {log && request.cursor && <button type="button" onClick={() => load(null)}>{t.newest}</button>}
    </>
  );
}
