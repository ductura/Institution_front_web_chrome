"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { browserTransport, createApi } from "@/client/api";
import { watchSessionEnd } from "@/client/session-end";
import { browserMarkStore, currentSession, hasEnded, type SessionMark } from "@/client/session-marks";
import { oglStyles as o } from "@/components/editor/ogl-dialog/parts";
import { dayHeading, OpeningTime } from "./AccessLogView";
import { readAccessLogPage, type AccessLogRead } from "./read";

type Props = { documentId: string; href: string; session: SessionMark };

// The log has windows, not presence or proof that any text was received.
// Retain only the date and clock range. No names or ordering within a window.
function latest(log: AccessLogRead) {
  if (log.kind !== "ok" || log.continued) return "unavailable";
  for (const day of log.days) {
    for (const { role, surface, at, from, to } of day.entries) {
      if (surface === "live_view" && (role === "teacher" || role === "seminar_teacher" || role === "mentor")) {
        return { date: dayHeading(day), at, from, to };
      }
    }
  }
  return "empty";
}

export function DraftAccess(props: Props) {
  return <Access key={JSON.stringify([props.documentId, props.href, props.session.tag, props.session.at])} {...props} />;
}

function Access({ documentId, href, session }: Props) {
  const request = useRef<AbortController | null>(null);
  const [shown, setShown] = useState<ReturnType<typeof latest> | "loading" | "ended" | null>(null);
  const { tag, at } = session;
  const cancel = () => {
    request.current?.abort();
    request.current = null;
  };
  useLayoutEffect(() => {
    const hide = () => {
      cancel();
      flushSync(() => setShown(old => old === "ended" ? old : null));
    };
    const end = () => {
      cancel();
      flushSync(() => setShown("ended"));
    };
    const check = () => { if (currentSession(browserMarkStore())?.tag !== tag) end(); };
    const visibility = () => { if (document.hidden) hide(); };
    const watcher = watchSessionEnd({ tag, at }, end);
    window.addEventListener("pagehide", hide);
    window.addEventListener("storage", check);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      cancel();
      watcher.close();
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("storage", check);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [tag, at]);

  function current() {
    const store = browserMarkStore();
    return !document.hidden && documentId !== "" && currentSession(store)?.tag === tag && !hasEnded(store, session);
  }
  async function read() {
    if (shown !== null) {
      cancel();
      setShown(null);
      return;
    }
    if (!current()) return setShown("unavailable");
    const controller = new AbortController();
    request.current = controller;
    setShown("loading");
    const client = createApi({ fetchImpl: (url, init) => browserTransport(url, {
      ...init, signal: init?.signal ? AbortSignal.any([controller.signal, init.signal]) : controller.signal,
    }) });
    const answer = await readAccessLogPage(client, documentId, null).catch(() => null);
    if (request.current !== controller) return;
    request.current = null;
    if (!current() || answer?.kind === "signedOut") return setShown("ended");
    setShown(answer ? latest(answer) : "unavailable");
  }

  if (shown === "ended") return null;
  return <section>
    <button className={o.soft} type="button" aria-expanded={shown !== null} onClick={read}>
      {shown === null ? "Provjeri pristup nastavnika ili mentora tijekom pisanja" :
        shown === "loading" ? "Odustani od provjere" : "Sakrij pristup"}
    </button>
    {shown !== null && <div role="status">
      {shown === "loading" ? "Učitavam dnevnik pristupa." : shown === "unavailable" ? "Dnevnik trenutačno nije dostupan." :
        shown === "empty" ? "Na prvoj stranici dnevnika nema zapisa o takvom pristupu." :
        <p>Posljednji zabilježeni pristup nastavnika ili mentora radu u pisanju. {shown.date} <OpeningTime row={shown} /> po zagrebačkom vremenu.</p>}
      {typeof shown === "object" && <p>Iz zapisa se ne vidi je li tekst prikazan ni čita li ga netko sada.</p>}
      {(shown === "empty" || typeof shown === "object") &&
        <a href={href} target="_blank" rel="noopener">Dnevnik pristupa (nova kartica)</a>}
    </div>}
  </section>;
}
