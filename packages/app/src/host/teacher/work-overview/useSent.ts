"use client";

import { useEffect, useMemo, useState } from "react";

import { readTimeMachineVersions, type TimeMachineVersion } from "@/client/time-machine";
import type { SentMark } from "./columns";

/** The versions sent, oldest first, named as in "Svi podaci" (`versionLines`), the same for both roles and whatever became of the work since; one whose time is hidden has no place. */
export function sentMarks(versions: readonly Pick<TimeMachineVersion, "kind" | "revision" | "savedMinute">[]): readonly SentMark[] {
  const sent = [...new Map(versions.filter((v) => v.kind === "submission").map((v) => [v.revision, v])).values()].sort((a, b) => a.revision - b.revision);
  return sent.flatMap((v, i) => (v.savedMinute === null ? [] : [{ kind: i === sent.length - 1 ? "submitted" as const : "review" as const, at: v.savedMinute }]));
}

const NONE: readonly SentMark[] = [];

/** Nothing while they are read or cannot be: a missing mark claims nothing. */
export function useSent(documentId: string, wanted: boolean): readonly SentMark[] {
  // A summary that returns after an interruption needs fresh marks even for the same work.
  const request = useMemo(() => ({ documentId, wanted }), [documentId, wanted]);
  const [read, setRead] = useState<{ request: typeof request; marks: readonly SentMark[] } | null>(null);
  useEffect(() => {
    if (!request.wanted) return;
    let live = true;
    void readTimeMachineVersions(request.documentId).then((next) => { if (live && next.kind === "ready") setRead({ request, marks: sentMarks(next.versions) }); });
    return () => { live = false; };
  }, [request]);
  return read?.request === request ? read.marks : NONE;
}
