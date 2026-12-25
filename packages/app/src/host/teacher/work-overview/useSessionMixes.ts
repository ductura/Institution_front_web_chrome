"use client";

import { useEffect, useState } from "react";

import { loadReplay } from "@/client/replay";
import type { SessionMix } from "./session-mix";

/** The words by kind of every session, once the record is read and verified; null before that and when it cannot be. */
export function useSessionMixes(documentId: string, wanted: boolean): ReadonlyMap<string, SessionMix> | null {
  const [read, setRead] = useState<{ id: string; mixes: ReadonlyMap<string, SessionMix> } | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let live = true;
    void Promise.all([loadReplay(documentId, () => live), import("./session-mix")]).then(([outcome, { sessionMixes }]) => {
      if (live && outcome.kind === "ok") setRead({ id: documentId, mixes: sessionMixes(outcome.player, outcome.sessions) });
    }, () => undefined);
    return () => { live = false; };
  }, [documentId, wanted]);
  return read?.id === documentId ? read.mixes : null;
}
