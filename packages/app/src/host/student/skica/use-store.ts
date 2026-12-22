"use client";

import { useEffect, useState } from "react";

import { readJournalScope, type ScopeRead } from "../../../../../../src/components/editor/EditorPage.scope.ts";
import { SkicaStore } from "./store.ts";

/** The person's scope, or why there is none; the store needs no more of the session than that. */
type PersonRead = Pick<Extract<ScopeRead, { kind: "scope" }>, "kind" | "scope"> | Exclude<ScopeRead, { kind: "scope" }>;

export type SkicaStoreState = { kind: "loading" } | { kind: "ready"; store: SkicaStore } | { kind: "unavailable" };

/**
 * The person's skice on this device. Only the opaque person scope is read (as the editor does);
 * skice are kept apart from the works' journal, and a sign-out leaves them for the person's next sign-in.
 */
export function useSkicaStore(read: () => Promise<PersonRead> = () => readJournalScope()): SkicaStoreState {
  const [state, setState] = useState<SkicaStoreState>({ kind: "loading" });
  useEffect(() => {
    let live = true;
    read().then((scope) => {
      if (!live) return;
      if (scope.kind !== "scope") return setState({ kind: "unavailable" });
      setState({ kind: "ready", store: new SkicaStore(scope.scope) });
    }, () => live && setState({ kind: "unavailable" }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return state;
}
