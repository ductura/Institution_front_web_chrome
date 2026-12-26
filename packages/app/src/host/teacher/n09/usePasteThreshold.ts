"use client";

import { useEffect, useRef, useState } from "react";

import { fetchProcessSummary } from "@/client/process-summary";

/**
 * Both readers use the faculty's threshold. The server permits an owner's read and logs only a teacher's read.
 * Read once after the replay is verified; the player never waits for this optional display information.
 */
export function usePasteThreshold(documentId: string, replayRead: boolean, current: () => boolean): number | null {
  const [above, setAbove] = useState<{ id: string; value: number } | null>(null);
  const summaryFor = useRef<{ id: string } | null>(null);
  const opened = useRef<string | null>(null);
  const active = useRef(false);
  // An answer for a work that is no longer open must not land, even while the next replay is still loading.
  useEffect(() => {
    active.current = true;
    if (opened.current !== documentId) { opened.current = documentId; summaryFor.current = null; }
    // Keep an in-flight read through StrictMode's setup/cleanup cycle; a real unmount still drops its answer.
    return () => { active.current = false; };
  }, [documentId]);
  useEffect(() => {
    if (!replayRead || summaryFor.current?.id === documentId) return;
    const reading = { id: documentId };
    summaryFor.current = reading;
    void fetchProcessSummary(documentId, current).then((read) => {
      if (!active.current || summaryFor.current !== reading) return;
      // A failed read can be retried with the replay. Successful reads are not repeated by playback or replay retries.
      if (read.kind !== "ok") summaryFor.current = null;
      else if (current()) setAbove({ id: documentId, value: read.summary.pastes.listedAboveCharacters });
    });
  }, [documentId, replayRead, current]);
  // R-203: a threshold of an earlier reading does not outlive a record that can no longer be read.
  return replayRead && above?.id === documentId ? above.value : null;
}
