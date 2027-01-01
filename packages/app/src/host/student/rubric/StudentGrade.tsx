"use client";

import { Card } from "@ductura/ui";
import { useEffect, useState } from "react";
import { createApi, goToSignIn } from "@/client/api";
import { watchSessionEnd } from "@/client/session-end";
import { browserMarkStore, currentSession, type SessionMark } from "@/client/session-marks";

import { spacedDate } from "../../settings/region/region";
import { useRegion } from "../../settings/region/use-region";
import { LoadAlert } from "../../states/States";
import { readGrade, type GradeRead, type PublishedGrade } from "./grade-read";
import { studentGradeHr as t } from "./messages.hr";

const line = (g: PublishedGrade): string => {
  const parts = [t.gradeNames[g.grade] ?? g.grade];
  if (g.points) parts.push(t.points(g.points.value, g.points.max));
  if (g.previousGrade !== null) parts.push(t.from(t.gradeNames[g.previousGrade] ?? g.previousGrade));
  return parts.join(", ");
};

/** The published working grade of a work and its history. Before publication, and on any refusal, it shows nothing about a grade. */
export function StudentGrade({ documentId, here, call, session }: { documentId: string; here: string; call?: ReturnType<typeof createApi>; session?: SessionMark }) {
  const [state, setState] = useState<{ documentId: string; read: GradeRead } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const { date } = useRegion("hr");
  useEffect(() => {
    let active = true;
    setState(null);
    const watcher = watchSessionEnd(session ?? currentSession(browserMarkStore()), () => {
      setState({ documentId, read: { kind: "signedOut" } });
    });
    if (!watcher.ended()) {
      void readGrade(call ?? createApi(), documentId).then((read) => {
        if (!active || watcher.ended()) return;
        setState({ documentId, read });
        if (read.kind === "signedOut") goToSignIn(here);
      });
    }
    return () => { active = false; watcher.close(); };
  }, [attempt, call, documentId, here, session]);

  const read = state?.documentId === documentId ? state.read : null;
  if (read === null || read.kind === "none" || read.kind === "signedOut" || read.kind === "notFound") return null;
  if (read.kind === "unavailable") return <LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: () => setAttempt((n) => n + 1) }} />;
  const earlier = read.history.filter((h) => h.id !== read.grade.id);
  return (
    <Card level={2} title={t.heading}>
      <p>{t.note}</p>
      <p role="status" data-appearance-element="published-grade"><strong>{line(read.grade)}</strong></p>
      {read.grade.reason !== null && <p data-appearance-element="grade-reason">{t.reasonIs(read.grade.reason)}</p>}
      {earlier.length > 0 && <><h3>{t.historyHeading}</h3>
        <ul data-appearance-element="grade-history">{earlier.map((g) => <li key={g.id}><time dateTime={g.publishedAt}>{spacedDate(date(g.publishedAt))}</time>{" "}{line(g)}{g.reason !== null && <p>{t.reasonIs(g.reason)}</p>}</li>)}</ul></>}
    </Card>
  );
}
