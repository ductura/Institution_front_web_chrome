"use client";

import { useEffect, useState } from "react";

import { fetchReplayRecord, replayStepsFor } from "@/client/replay";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import type { SessionMix, Span } from "./session-mix";

type Read = { id: string; mixes: ReadonlyMap<string, SessionMix> };

async function readMixes(id: string, sessions: readonly Span[], current: () => boolean): Promise<Read | null> {
  const [read, { segmentSpans, sessionMixes }] = await Promise.all([fetchReplayRecord(id, current), import("./session-mix")]);
  const steps = read.kind === "ok" && current() ? replayStepsFor(read.record) : null;
  if (read.kind !== "ok" || steps === null) return null;
  const player = await buildReplayPlayer(read.record, steps);
  return player.ok ? { id, mixes: sessionMixes(player, segmentSpans(read.record.segments), sessions) } : null;
}

/** The words by kind of every one of `sessions`, once the record is read and verified; null before that and when it cannot be. */
export function useSessionMixes(documentId: string, sessions: readonly Span[]): ReadonlyMap<string, SessionMix> | null {
  const [read, setRead] = useState<Read | null>(null);
  // The rows are made anew when the details of the summary arrive; the record is read again only for other sessions.
  const known = JSON.stringify(sessions.map(({ from, to }) => ({ from, to })));
  useEffect(() => {
    const spans = JSON.parse(known) as Span[];
    if (spans.length === 0) return;
    let live = true;
    void readMixes(documentId, spans, () => live).then((next) => { if (live && next !== null) setRead(next); }, () => undefined);
    return () => { live = false; };
  }, [documentId, known]);
  return read?.id === documentId ? read.mixes : null;
}
