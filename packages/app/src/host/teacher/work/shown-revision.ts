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
import { useEffect, useMemo, useReducer, useRef, useState } from "react";

import { readTeacherLiveState, type LiveRead, type LiveSubmission } from "../../../../../../src/client/live-reader";
import { readShownVersions, type CommentState, type ShownVersions } from "../../../../../../src/client/shown-versions";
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
  read: VersionsRead = readShownVersions, check: SnapshotCheck = readTeacherLiveState, submission?: LiveSubmission, sharedRevision?: number,
) {
  const [attempt, refresh] = useReducer((n: number) => n + 1, 0);
  const [shown, setShown] = useState<{ key: symbol; revision: number | null; commentState?: CommentState } | null>(null);
  // Distinguish two visits to identical bytes, even if the intermediate
  // request is still in flight, or the view was temporarily disabled.
  const expectedRevision = submission?.revision;
  const key = useMemo(() => Symbol(), [documentId, hash, submitted, enabled, attempt, expectedRevision, submission?.attempt, sharedRevision]);
  // Asked at the time of the request and of the answer, never a reason to read again.
  const calls = useRef({ current, read, check });
  calls.current = { current, read, check };
  useEffect(() => {
    const { current: alive, read: versions, check: confirm } = calls.current;
    if (!enabled || hash === null || sharedRevision !== undefined || !alive()) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const active = () => live && calls.current.current();
    let waiting = false;
    const delays = [1500, 5000, 15000, 30000];
    const retryLater = (snapshot: string, attempt: number) => {
      waiting = true;
      if (attempt < delays.length) timer = setTimeout(() => { void resolve(snapshot, attempt + 1); }, delays[attempt]);
    };
    async function resolve(snapshot: string, attempt: number) {
      waiting = false;
      if (!active()) return;
      const result = await versions(documentId, snapshot, submitted);
      if (!active()) return;
      if (result.kind !== "ready") {
        setShown(null);
        if (result.kind === "unavailable") retryLater(snapshot, attempt);
        return;
      }
      const revision = result.confirmedRevision === undefined ? shownRevision(result.versions, submitted) : result.confirmedRevision;
      if (expectedRevision !== undefined && revision !== expectedRevision) {
        setShown(null);
        retryLater(snapshot, attempt);
        return;
      }
      if (result.confirmedRevision !== undefined) {
        setShown({ key, revision: result.confirmedRevision, commentState: result.commentState });
        if (result.confirmedRevision === null) retryLater(snapshot, attempt);
        return;
      }
      // A newer publication can overtake the versions request before the next
      // poll. Revalidate the displayed ETag after reading the list. A held
      // submission is immutable and may still be on screen after a return.
      if (!submitted && revision !== null) {
        const state = await confirm(documentId, snapshot);
        if (!active()) return;
        const same = state.kind === "unchanged" || (state.kind === "state" && state.hash === snapshot);
        if (!same || state.submitted) {
          setShown(null);
          if (state.kind === "unavailable") retryLater(snapshot, attempt);
          return;
        }
      }
      setShown({ key, revision });
    }
    const resume = () => {
      if (!waiting || !active()) return;
      clearTimeout(timer);
      void resolve(hash, 0);
    };
    // Mobile browsers can restore a background tab without a focus or online event.
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") resume();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("online", resume);
    window.addEventListener("focus", resume);
    void resolve(hash, 0);
    return () => {
      live = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("online", resume);
      window.removeEventListener("focus", resume);
    };
  }, [documentId, hash, submitted, enabled, key, expectedRevision, sharedRevision]);
  if (enabled && hash !== null && sharedRevision !== undefined) {
    return { revision: sharedRevision,
      commentState: { documentId, revision: sharedRevision, hash, submitted: false, shared: true } satisfies CommentState,
      refresh: () => { if (calls.current.current()) refresh(); } };
  }
  const verified = enabled && shown?.key === key ? shown : null;
  return { revision: verified?.revision ?? null, commentState: verified?.commentState,
    refresh: () => { if (calls.current.current()) refresh(); } };
}
