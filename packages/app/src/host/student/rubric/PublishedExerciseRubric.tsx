"use client";

import { useEffect, useState } from "react";
import { Card, RouteLoading } from "@ductura/ui";
import { createApi, goToSignIn } from "@/client/api";
import { watchSessionEnd } from "@/client/session-end";
import { browserMarkStore, currentSession, type SessionMark } from "@/client/session-marks";

import { readPublishedExerciseRubric, type PublishedRead } from "../../exercise-rubric/publication";
import { LoadAlert } from "../../states/States";
import { publishedExerciseRubricHr as t } from "./messages.hr";

/** Callers supply the confirmed work document, never the assignment identifier. */
export function PublishedExerciseRubric({ documentId, here, session }: {
  documentId: string; here: string; session?: SessionMark;
}) {
  const [state, setState] = useState<{ documentId: string; read: PublishedRead } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setState(null);
    const watcher = watchSessionEnd(session ?? currentSession(browserMarkStore()), () => {
      setState({ documentId, read: { kind: "signedOut" } });
    });
    if (!watcher.ended()) {
      void readPublishedExerciseRubric(createApi(), documentId).then((read) => {
        if (!active || watcher.ended()) return;
        setState({ documentId, read });
        if (read.kind === "signedOut") goToSignIn(here);
      });
    }
    return () => { active = false; watcher.close(); };
  }, [attempt, documentId, here, session]);

  const read = state?.documentId === documentId ? state.read : null;
  if (read?.kind === "signedOut") return null;
  return <Card level={2} title={t.heading}>
    {read === null ? <RouteLoading label={t.loading} /> : read.kind === "empty" ? <p role="status">{t.empty}</p>
      : read.kind === "notFound" ? <p role="status">{t.gone}</p>
      : read.kind === "unavailable" ? <LoadAlert body={t.unavailable}
        retry={{ label: t.retry, onRetry: () => setAttempt((n) => n + 1) }} />
      : read.kind === "ready" && <>
        {read.selections.length > 0 && <ul>
          {read.selections.map(({ id, title, label, descriptor }) => <li key={id}>
            <strong>{title}</strong><p>{label}{descriptor === "" ? null : ` — ${descriptor}`}</p>
          </li>)}
        </ul>}
        {read.feedback !== null && <p style={{ whiteSpace: "pre-wrap" }}>{read.feedback}</p>}
      </>}
  </Card>;
}
