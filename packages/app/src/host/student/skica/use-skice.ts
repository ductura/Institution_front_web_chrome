"use client";

import { useCallback, useEffect, useState } from "react";

import { pagePerson } from "../../../../../../src/client/page-person.ts";
import { readJournalScope } from "../../../../../../src/components/editor/EditorPage.scope.ts";
import { paperBlocks, wordsOf, type PaperBlock } from "../read/paper-text";
import { skicaText as t } from "./messages.hr";
import type { SkicaMeta, SkicaStore } from "./store.ts";
import { useSkicaStore } from "./use-store";

export type Skica = SkicaMeta & { readonly words: number; readonly blocks: readonly PaperBlock[] };
export type Skice = {
  /** Newest first; none while the device's store is read and when it cannot be. */
  readonly items: readonly Skica[];
  readonly problem: string | null;
  readonly remove: (id: string) => Promise<boolean>;
};

/** The shell has read the session before the home page shows, so its person is used and the session is not read again. */
const homePerson = async () => {
  const person = pagePerson();
  return person === null ? readJournalScope() : { kind: "scope" as const, scope: person };
};

/** The skice of one store. Nothing here reaches a server. */
export function useSkiceOf(store: SkicaStore | null): Skice {
  const [items, setItems] = useState<readonly Skica[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (store === null) return;
    try {
      const metas = await store.list();
      const docs = await Promise.all(metas.map((meta) => store.read(meta.id)));
      setItems(metas.map((meta, i) => {
        const blocks = paperBlocks(docs[i]?.text ?? null);
        return { ...meta, blocks, words: wordsOf(blocks) };
      }));
    } catch { setProblem(t.unavailable); }
  }, [store]);
  useEffect(() => { void load(); }, [load]);
  const remove = async (id: string) => {
    setProblem(null);
    try { await store?.remove(id); } catch { setProblem(t.removeFailed); return false; }
    await load();
    return true;
  };
  return { items, problem, remove };
}

/** The skice of the signed-in person on this device. */
export function useSkice(): Skice {
  const state = useSkicaStore(homePerson);
  return useSkiceOf(state.kind === "ready" ? state.store : null);
}
