"use client";

// WEB-TEMPO-PISANJA: the goal and the pace of one assignment, in the instructions of the work ("Tempo pisanja") and,
// as one line, at the foot of the right panel. Only a description of the state, no mark and no comparison.
import { useEffect, useState } from "react";

import { Card, RouteLoading } from "@ductura/ui";
import { createApi, goToSignIn } from "@/client/api";
import { useLocalSignedOutIfAny, useLocalWordsIfAny } from "@/components/editor/LocalDocument";

import { LoadAlert } from "../../states/States";
import { readTeam } from "../../student/work-team/read";
import { dayHr, paceView } from "./model";
import { writingPaceHr as t } from "./messages.hr";
import { readPace, type PaceRead } from "./read";

const PACE_RETRY = "ductura:writing-pace-retry";

/** The read of one assignment's pace; `null` while it loads. Signs in again when the session is gone. */
export function usePaceRead(assignmentId: string, here: string): { read: PaceRead | null; retry: () => void } {
  const [read, setRead] = useState<PaceRead | null>(null);
  // D-118: once the session ended, here or in another tab, the fetched writing history is dropped and no read is kept.
  const sessionEnded = useLocalSignedOutIfAny();
  const [attempt, setAttempt] = useState(0);
  // A retry in one view reads again in every view of the same assignment (the card and the footer line).
  useEffect(() => {
    const on = (event: Event) => { if ((event as CustomEvent<string>).detail === assignmentId) setAttempt((n) => n + 1); };
    document.addEventListener(PACE_RETRY, on);
    return () => document.removeEventListener(PACE_RETRY, on);
  }, [assignmentId]);
  useEffect(() => {
    let live = true;
    setRead(null);
    if (sessionEnded) return () => { live = false; };
    void readPace(createApi(), assignmentId).then((r) => {
      if (!live) return;
      if (r.kind === "signedOut") return goToSignIn(here);
      setRead(r);
    });
    return () => { live = false; };
  }, [assignmentId, here, attempt, sessionEnded]);
  return { read: sessionEnded ? null : read, retry: () => document.dispatchEvent(new CustomEvent(PACE_RETRY, { detail: assignmentId })) };
}

/** Who sees the figures. Whether the work is shared is the server's answer (student.work-team.get), never a guess. */
function PaceReaders({ assignmentId }: { assignmentId: string }) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setText(null);
    void readTeam(createApi(), assignmentId).then((team) => {
      if (!live) return;
      if (team.kind !== "ok") return setText(t.either);
      setText(team.view.state === "member" && team.view.documentMode === "shared_document" ? t.shared : t.own);
    });
    return () => { live = false; };
  }, [assignmentId]);
  return text === null ? null : <p data-testid="pace-readers">{text}</p>;
}

/** The card over a finished read (`null` while it loads). */
export function WritingPaceView({ assignmentId, read, retry, liveWords }: { assignmentId: string; read: PaceRead | null; retry: () => void; liveWords?: number | null }) {
  if (read === null || read.kind === "signedOut") return <Card level={2} title={t.title}><RouteLoading label={t.loading} /></Card>;
  if (read.kind === "unavailable") {
    return <Card level={2} title={t.title}><div data-testid="pace-state"><LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: retry }} /></div></Card>;
  }
  if (read.kind === "notFound" || read.kind === "forbidden") {
    return <Card level={2} title={t.title}><p role="status" data-testid="pace-state">{read.kind === "notFound" ? t.gone : t.forbidden}</p></Card>;
  }
  const { body } = read;
  const view = paceView(body, liveWords);
  const goal = t.goal(body.scope.wordMin, body.scope.wordMax);
  const now = liveWords ?? body.wordsNow;
  return (
    <Card level={2} title={t.title}>
      {view.line !== "" && <p role="status" data-testid="pace-line" data-pace-state={view.state}>{view.line}</p>}
      {goal !== "" && <p data-testid="pace-goal">{goal}</p>}
      {now !== null && <p data-testid="pace-now">{t.wordsNow(now)}</p>}
      <p data-testid="pace-due">{t.due(dayHr(body.deadlineDay))}</p>
      {body.history.length > 0 && (
        <>
          <h3>{t.history}</h3>
          <ul data-testid="pace-history">
            {body.history.slice(-7).map((h) => <li key={h.day}>{t.historyRow(dayHr(h.day), h.words, h.change)}</li>)}
          </ul>
        </>
      )}
      <PaceReaders assignmentId={assignmentId} />
    </Card>
  );
}

/** The card of one assignment. */
export function WritingPaceCard({ assignmentId, here }: { assignmentId: string; here: string }) {
  const { read, retry } = usePaceRead(assignmentId, here);
  const sessionEnded = useLocalSignedOutIfAny();
  // The editor's own (schema-aware) count, the same source as the footer line; null outside an open text.
  const liveWords = useLocalWordsIfAny();
  if (sessionEnded) return null; // the session ended: no writing activity stays on the screen
  return <WritingPaceView assignmentId={assignmentId} read={read} retry={retry} liveWords={liveWords} />;
}
