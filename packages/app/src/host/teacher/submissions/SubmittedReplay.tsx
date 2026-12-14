"use client";

import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Button } from "@ductura/ui";
import { watchSessionEnd, type SessionWatch } from "@/client/session-end";
import { readTeacherWorkAccess } from "@/client/teacher-work";
import type { ReplayOutcome } from "@/client/replay";
import type { SubmittedReplayTarget } from "@/client/replay-record/submitted-replay";
import { submissionsMessages as text } from "./messages.hr";

const Player = lazy(async () => ({ default: (await import("../n09/ReplayPage")).N09Player }));

/** Mounted only on the opened revision. Loading or dismissing it never reopens the submission. */
export default function SubmittedReplay({ target }: { target: SubmittedReplayTarget }) {
  const [outcome, setOutcome] = useState<ReplayOutcome | "loading" | null>(null);
  const watch = useRef<SessionWatch | null>(null);
  const request = useRef(0);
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
    const listener = watchSessionEnd(access.value, () => {
      if (run === request.current) setOutcome({ kind: "signedOut" });
    });
    watch.current = listener;
    const current = () => run === request.current && !listener.ended();
    if (!current()) return;
    const { loadSubmittedReplay } = await import("@/client/replay-record/submitted-replay");
    const result = await loadSubmittedReplay(target, current);
    if (current()) setOutcome(result);
  };

  if (outcome === "loading") return <p role="status">{text.replayLoading}</p>;
  if (outcome?.kind === "signedOut") return <p role="alert">{text.signedOut}</p>;
  if (outcome?.kind === "ok") {
    if (outcome.player.total === 0) return <p role="status">{text.replayEmpty}</p>;
    return <Suspense fallback={<p role="status">{text.replayLoading}</p>}>
      <Player player={outcome.player} sessions={outcome.sessions} target={{ kind: "step", index: 0 }} intro={text.replay} />
    </Suspense>;
  }
  return <>
    {outcome !== null && <p role="alert">{text.replayUnavailable}</p>}
    <Button tone="secondary" onClick={() => void open().catch(() => setOutcome({ kind: "unavailable" }))}>
      {outcome === null ? text.replay : text.retry}
    </Button>
  </>;
}
