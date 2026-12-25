"use client";

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "../n06/StudioIcons";
import replay from "../../submitted/replay.module.css";
import { watchSessionEnd, type SessionWatch } from "@/client/session-end";
import { readTeacherWorkAccess } from "@/client/teacher-work";
import type { ReplayOutcome } from "@/client/replay";
import { loadSubmittedReplay, type SubmittedReplayTarget } from "@/client/replay-record/submitted-replay";
import { positionScope } from "../n09/useReplayPosition";
import type { SessionMark } from "@/client/session-marks";
import { usePasteThreshold } from "../n09/usePasteThreshold";
import { readTeacherSubmissions, useSubmissions } from "../n09/submissions";
import { n09Messages } from "../n09/messages.hr";
import { useRecordWithheld } from "../n09/useRecordWithheld";
import { CommentThreads } from "../n09/CommentThreads";
import { SessionNotes } from "../n09/SessionNotes";
import { RecordLimits } from "../../shared/record-limits/RecordLimits";
import { submissionsMessages as text } from "./messages.hr";

const Story = lazy(async () => ({ default: (await import("../n09/Story")).Story }));
const Player = lazy(async () => ({ default: (await import("../n09/ReplayPage")).N09Player }));

/** Mounted only on the opened revision. Loading or dismissing it never reopens the submission. */
export default function SubmittedReplay({ target }: { target: SubmittedReplayTarget }) {
  const [session, setSession] = useState<SessionMark | null>(null);
  const [outcome, setOutcome] = useState<ReplayOutcome | "loading" | null>(null);
  const watch = useRef<SessionWatch | null>(null);
  const request = useRef(0);
  const verifiedCurrent = useRef<() => boolean>(() => false);
  const ready = outcome !== "loading" && outcome?.kind === "ok" && outcome.player.total > 0;
  const pasteAbove = usePasteThreshold(target.documentId, ready, verifiedCurrent.current);
  const readHistory = useCallback(() => readTeacherSubmissions(target.assignmentId, target.studentId), [target.assignmentId, target.studentId]);
  const submissions = useSubmissions(readHistory, target.documentId, ready, verifiedCurrent.current);
  const notFound = outcome !== "loading" && outcome?.kind === "notFound";
  const withheld = useRecordWithheld(target.documentId, notFound);
  useEffect(() => () => {
    request.current++;
    watch.current?.close();
    watch.current = null;
  }, []);

  const open = async () => {
    const run = ++request.current;
    watch.current?.close();
    watch.current = null;
    setOutcome("loading");
    const access = await readTeacherWorkAccess();
    if (run !== request.current) return;
    if (access.kind !== "ready") {
      setOutcome({ kind: access.kind === "signedOut" ? "signedOut" : "unavailable" });
      return;
    }
    setSession(access.value);
    const listener = watchSessionEnd(access.value, () => {
      if (run === request.current) setOutcome({ kind: "signedOut" });
    });
    watch.current = listener;
    const current = () => run === request.current && !listener.ended();
    // Keep this exact read's guard: a later request must never revive an older summary response.
    verifiedCurrent.current = current;
    if (!current()) return;
    const result = await loadSubmittedReplay(target, current);
    if (current()) setOutcome(result);
  };

  if (outcome === "loading" || (notFound && withheld === null)) return <p role="status">{text.replayLoading}</p>;
  if (notFound && withheld === true) return <p role="status">{text.replayWithheld}</p>;
  if (outcome?.kind === "signedOut") return <p role="alert">{text.signedOut}</p>;
  if (outcome?.kind === "ok") {
    if (outcome.player.total === 0) return <p role="status">{text.replayEmpty}</p>;
    return <><div className={replay.player}><Suspense fallback={<p role="status">{text.replayLoading}</p>}>
      <SessionNotes documentId={target.documentId} sessions={outcome.sessions}><CommentThreads documentId={target.documentId} current={verifiedCurrent.current}><Player positionKey={positionScope(session?.tag, "teacher", target.documentId, target.revision)} positionSession={session}
        player={outcome.player} sessions={outcome.sessions} target={{ kind: "step", index: 0 }} intro={text.replay} pasteAbove={pasteAbove} submitted={target.revision} submissions={submissions}
        exit={{ label: n09Messages.back.submitted }} /></CommentThreads></SessionNotes>
    </Suspense></div><Suspense fallback={null}><Story player={outcome.player} sessions={outcome.sessions} /></Suspense><RecordLimits /></>;
  }
  return <>
    {outcome !== null && <p role="alert">{text.replayUnavailable}</p>}
    <button type="button" className={replay.play} onClick={() => void open().catch(() => setOutcome({ kind: "unavailable" }))}>
      <Icon name="play" />{outcome === null ? text.replay : text.retry}
    </button>
  </>;
}
