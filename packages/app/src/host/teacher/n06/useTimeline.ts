"use client";

// The reads "Kako je rad nastao" is drawn from, the same for the live work, the summary and the student's own page.
import { useEffect, useMemo, useState } from "react";

import type { SummaryOutcome } from "@/client/process-summary";
import { workFrameMessages as text } from "./messages.hr";
import { sessionRows, type SessionRow } from "./timeline-model";
import { readTimelineRhythm, readTimelineWords, type TimelineWords } from "./timeline-read";

type Bursts = readonly { gapsMs: readonly number[]; recordedAt: string }[];

/** R-203: a summary that is still read or cannot be read is never told as a work without sessions. */
export function noSessionsText(summary: SummaryOutcome | null): string {
  return summary === null ? text.timelineLoading : summary.kind === "ok" ? text.timelineEmpty : text.timelineUnavailable;
}

export function useTimeline(documentId: string, summary: SummaryOutcome | null): {
  readonly rows: readonly SessionRow[];
  /** Null while the rhythm is off for the work or cannot be read: then neither pauses, rhythm nor speed are shown. */
  readonly bursts: Bursts | null;
  readonly known: TimelineWords | null;
} {
  const [rhythm, setRhythm] = useState<{ readonly of: string; readonly bursts: Bursts | null } | null>(null);
  useEffect(() => {
    let live = true;
    void readTimelineRhythm(documentId).then((b) => { if (live) setRhythm({ of: documentId, bursts: b }); });
    return () => { live = false; };
  }, [documentId]);
  const read = summary?.kind === "ok" ? summary.summary : null;
  // R-203: the rhythm goes with the summary, so neither an earlier reading nor another work leaves its speed behind.
  const bursts = read !== null && rhythm?.of === documentId ? rhythm.bursts : null;
  const items = read?.sessions.items;
  const [added, setAdded] = useState<{ readonly of: typeof items; readonly read: TimelineWords | null } | null>(null);
  useEffect(() => {
    if (items === undefined || items.length === 0) return;
    let live = true;
    void readTimelineWords(documentId, items).then((next) => { if (live) setAdded({ of: items, read: next }); });
    return () => { live = false; };
  }, [documentId, items]);
  const known = added !== null && added.of === items ? added.read : null;
  const rows = useMemo(() => (read === null ? [] : sessionRows(read.sessions.items, read.pastes.listed, known?.words ?? null, known?.insertedAt, known?.restores)), [read, known]);
  return { rows, bursts, known };
}
