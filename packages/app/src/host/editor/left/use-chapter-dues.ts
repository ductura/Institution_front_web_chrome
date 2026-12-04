"use client";

// ED-CIJELI B103: the student's own deadlines of chapters, read from and written to the work's plan state
// (draft-panel/chapter-dues.ts). One change at a time per hook; every hook of the page hears a saved change.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { createDuesApi, type DuesApi } from "../draft-panel/chapter-dues";
import type { ChapterDues } from "../draft-panel/draft-model";

export type DuesState = "loading" | "ready" | "signedOut" | "unavailable";
export type DueSet = "saved" | "conflict" | "uncertain" | "signedOut" | "unavailable";

const CHANGED = "ductura:chapter-dues-changed";

/** The dues port may be replaced in tests. A chapter without an entry has no deadline. */
export function useChapterDues(documentId: string, api?: DuesApi): {
  readonly state: DuesState;
  readonly dues: ChapterDues;
  readonly set: (nodeId: string, day: string | null) => Promise<DueSet>;
  readonly busy: boolean;
} {
  const dues = useMemo(() => api ?? createDuesApi(), [api]);
  const [state, setState] = useState<DuesState>("loading");
  const [held, setHeld] = useState<ChapterDues>({});
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  useEffect(() => {
    if (documentId === "") return undefined;
    const stop = new AbortController();
    const load = () => {
      void dues.read(documentId, stop.signal).then((read) => {
        if (stop.signal.aborted) return;
        if (read.kind === "ready") { setHeld(read.dues); setState("ready"); } else setState(read.kind);
      });
    };
    load();
    const heard = (e: Event) => { if ((e as CustomEvent<string>).detail === documentId) load(); };
    window.addEventListener(CHANGED, heard);
    return () => { stop.abort(); window.removeEventListener(CHANGED, heard); };
  }, [documentId, dues]);

  const set = useCallback(async (nodeId: string, day: string | null): Promise<DueSet> => {
    setBusy(true);
    const done = await dues.set(documentId, nodeId, day);
    if (alive.current) setBusy(false);
    if (done.kind === "saved") {
      if (alive.current) { setHeld(done.dues); setState("ready"); }
      window.dispatchEvent(new CustomEvent(CHANGED, { detail: documentId }));
    }
    return done.kind;
  }, [dues, documentId]);

  return { state: documentId === "" ? "unavailable" : state, dues: held, set, busy };
}
