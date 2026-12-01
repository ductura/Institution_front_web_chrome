"use client";

import { useEffect, useState } from "react";
import { Card } from "@ductura/ui";
import { createApi, goToSignIn } from "@/client/api";
import { watchSessionEnd } from "@/client/session-end";
import { browserMarkStore, currentSession, type SessionMark } from "@/client/session-marks";

import { useLocale } from "../../../i18n";
import { defaultExerciseCriteria, readPublishedExerciseRubric, type PublishedRead } from "../../exercise-rubric/publication";
import { LoadAlert } from "../../states/States";
import styles from "./PublishedExerciseRubric.module.css";

/** Callers supply the confirmed work document, never the assignment identifier. */
export function PublishedExerciseRubric({ documentId, here, session }: {
  documentId: string; here: string; session?: SessionMark;
}) {
  const { publishedExerciseRubric: t, exerciseRubricDefaults } = useLocale().app;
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
  if (read === null || read.kind === "signedOut" || read.kind === "notFound") return null;
  if (read.kind === "unavailable") {
    return <LoadAlert body={t.unavailable}
      retry={{ label: t.retry, onRetry: () => setAttempt((n) => n + 1) }} />;
  }
  const builtIns = read.kind === "ready" && read.rubricVersion === 0
    ? defaultExerciseCriteria(exerciseRubricDefaults)
    : [];
  return <div className={styles.feedbackCard}><Card level={2} title={t.heading}>
    {read.kind === "empty" ? <p role="status">{t.empty}</p> : read.kind === "ready" && <>
        {read.selections.length > 0 && <ul>
          {read.selections.map(({ id, level, title, label, descriptor }) => {
            const builtIn = builtIns.find((criterion) => criterion.id === id);
            return <li key={id}>
              <strong>{builtIn?.title ?? title}</strong>
              <p>{builtIn?.levels[level]?.label ?? label}{descriptor === "" ? null : ` — ${descriptor}`}</p>
            </li>;
          })}
        </ul>}
        {read.feedback !== null && <p style={{ whiteSpace: "pre-wrap" }}>{read.feedback}</p>}
      </>}
  </Card></div>;
}
