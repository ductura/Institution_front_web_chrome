"use client";

import { useEffect, useState } from "react";

import { readJournalScope, type ScopeRead } from "../../../../../../src/components/editor/EditorPage.scope.ts";
import { SkicaStore } from "./store.ts";

export type SkicaStoreState = { kind: "loading" } | { kind: "ready"; store: SkicaStore } | { kind: "unavailable" };

/**
 * The person's skice on this device. Only the opaque person scope is read (as the editor does);
 * skice are kept apart from the works' journal, so a sign-out never touches them.
 */
export function useSkicaStore(read: () => Promise<ScopeRead> = () => readJournalScope()): SkicaStoreState {
  const [state, setState] = useState<SkicaStoreState>({ kind: "loading" });
  useEffect(() => {
    let live = true;
    read().then((scope) => {
      if (!live) return;
      if (scope.kind !== "scope" || typeof localStorage === "undefined") setState({ kind: "unavailable" });
      else setState({ kind: "ready", store: new SkicaStore(localStorage, scope.scope) });
    }, () => live && setState({ kind: "unavailable" }));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return state;
}
