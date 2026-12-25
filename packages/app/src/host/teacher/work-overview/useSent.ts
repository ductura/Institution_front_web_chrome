"use client";

import { useEffect, useState } from "react";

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
  const [read, setRead] = useState<{ id: string; versions: readonly TimeMachineVersion[] } | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    void readTimeMachineVersions(documentId).then((next) => { if (live && next.kind === "ready") setRead({ id: documentId, versions: next.versions }); });
    return () => { live = false; };
  }, [documentId, wanted]);
  return read?.id === documentId ? sentMarks(read.versions) : NONE;
}
