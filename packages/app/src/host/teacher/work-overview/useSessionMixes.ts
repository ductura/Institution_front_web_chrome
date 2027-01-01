"use client";

import { useEffect, useMemo, useState } from "react";

import { fetchReplayRecord, replayStepsFor } from "@/client/replay";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import type { ChangeAt } from "./change-at";
import type { SessionMix, Span } from "./session-mix";

type Read = { id: string; mixes: ReadonlyMap<string, SessionMix>; changeAt: ChangeAt };
const NOTHING = { mixes: null, changeAt: null } as const;

async function readMixes(id: string, sessions: readonly Span[], current: () => boolean): Promise<Read | null> {
  const [read, { segmentSpans, sessionMixes }, { changeFinder }, { storyFinder }] = await Promise.all([
    fetchReplayRecord(id, current), import("./session-mix"), import("./change-at"), import("./paste-story")]);
  const steps = read.kind === "ok" && current() ? replayStepsFor(read.record) : null;
  if (read.kind !== "ok" || steps === null) return null;
  const player = await buildReplayPlayer(read.record, steps);
  if (!player.ok) return null;
  const spans = segmentSpans(read.record.segments);
  return { id, mixes: sessionMixes(player, spans, sessions), changeAt: Object.assign(changeFinder(player, spans, read.record.segments), { story: storyFinder(player, spans) }) };
}

/** The words by kind of every one of `sessions` and the way to the exact change of an event, once the record is read and verified; null before that and when it cannot be. */
export function useSessionMixes(documentId: string, sessions: readonly Span[]): Pick<Read, "mixes" | "changeAt"> | typeof NOTHING {
  // The rows are made anew when the details of the summary arrive; the record is read again only for other sessions.
  const known = JSON.stringify(sessions.map(({ from, to }) => ({ from, to })));
  const request = useMemo(() => ({ documentId, known }), [documentId, known]);
  const [read, setRead] = useState<(Read & { request: typeof request }) | null>(null);
  useEffect(() => {
    const spans = JSON.parse(known) as Span[];
    if (spans.length === 0) return;
    let live = true;
    void readMixes(documentId, spans, () => live).then((next) => { if (live && next) setRead({ ...next, request }); }, () => undefined);
    return () => { live = false; };
  }, [documentId, known, request]);
  return read?.request === request ? read : NOTHING;
}
