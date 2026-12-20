// INT-15-WEB: the revision of the work the teacher's view shows, so that a new
// comment names it (collaboration.comments.post create, API 1.97.0) and its
// thread can read "uz verziju V{n}".
//
// The live route sends bytes, not a revision number, so the number comes from
// work.versions.get (newest first, the submission before the checkpoint of its
// revision):
// - the view shows the submitted text: the newest submission;
// - before any submission the view shows the student's last published state:
//   the newest saved version, which the server takes as a revision the
//   teacher may read (up to the current one).
// `current()` is asked before each request: once the session has ended
// nothing is sent (F-093).
import { useEffect, useRef, useState } from "react";

import { readLiveState, type LiveRead } from "../../../../../../src/client/live-reader";
import { readShownVersions, type ShownVersions } from "../../../../../../src/client/shown-versions";
import type { TimeMachineVersion } from "../../../../../../src/client/time-machine";

/** The revision on screen from one page of versions; null when none can be named. */
export function shownRevision(versions: readonly TimeMachineVersion[], submitted: boolean): number | null {
  const shown = submitted ? versions.find((version) => version.kind === "submission") : versions[0];
  return shown?.revision ?? null;
}

type SnapshotCheck = (id: string, hash: string) => Promise<LiveRead>;
export type VersionsRead = (documentId: string, hash: string, submitted: boolean) => Promise<ShownVersions>;

/**
 * Reads the shown revision again whenever the text on screen changes (`hash`).
 * A change of text (its hash), of work or from the live to the submitted text
 * drops the last answer, so a revision read for other text is never named. Null while unknown, so no comment is sent with a guessed revision.
 */
export function useShownRevision(
  documentId: string, hash: string | null, submitted: boolean, current: () => boolean, enabled: boolean,
  read: VersionsRead = readShownVersions, check: SnapshotCheck = readLiveState,
): number | null {
  const [shown, setShown] = useState<{ key: string; revision: number | null } | null>(null);
  // The text hash is part of the key: a revision read for other text is never kept for this one.
  const key = `${submitted ? "submitted" : "live"}:${documentId}:${hash ?? ""}`;
  // Asked at the time of the request and of the answer, never a reason to read again.
  const calls = useRef({ current, read, check });
  calls.current = { current, read, check };
  useEffect(() => {
    const { current: alive, read: versions, check: confirm } = calls.current;
    if (!enabled || hash === null || !alive()) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const active = () => live && calls.current.current();
    async function resolve(snapshot: string, retry: boolean) {
      if (!active()) return;
      const result = await versions(documentId, snapshot, submitted);
      if (!active()) return;
      if (result.kind !== "ready") {
        setShown(last => last?.key === key ? last : null);
        return;
      }
      if (result.confirmedRevision !== undefined) {
        setShown({ key, revision: result.confirmedRevision });
        if (result.confirmedRevision === null && retry) {
          timer = setTimeout(() => { void resolve(snapshot, false); }, 1500);
        }
        return;
      }
      const revision = shownRevision(result.versions, submitted);
      // A newer publication can overtake the versions request before the next
      // poll. Revalidate the displayed ETag after reading the list. A held
      // submission is immutable and may still be on screen after a return.
      if (!submitted && revision !== null) {
        const state = await confirm(documentId, snapshot);
        if (!active()) return;
        const same = state.kind === "unchanged" || (state.kind === "state" && state.hash === snapshot);
        if (!same || state.submitted) {
          setShown(null);
          if (retry && state.kind === "unavailable") {
            timer = setTimeout(() => { void resolve(snapshot, false); }, 1500);
          }
          return;
        }
      }
      setShown({ key, revision });
    }
    void resolve(hash, true);
    return () => { live = false; clearTimeout(timer); };
  }, [documentId, hash, submitted, enabled, key]);
  return enabled && shown?.key === key ? shown.revision : null;
}
