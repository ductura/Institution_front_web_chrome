"use client";

// IDE-B1: loads the table tools when the work first has a table, or when a window for one is asked for.
import type { Editor } from "@tiptap/core";
import { useCallback, useEffect, useRef, useState } from "react";

export type TableTools = typeof import("./tools.ts");

let loaded: TableTools | undefined;

/** Loads the chunk once. Only a successful load is kept, never a rejected promise. */
export async function loadTableTools(): Promise<TableTools> {
  loaded ??= await import("./tools.ts");
  return loaded;
}

/** True from the first moment the document holds a table; it never turns back, so the tools stay. */
function useHasTable(editor: Editor | null): boolean {
  const [has, setHas] = useState(false);
  useEffect(() => {
    if (has || !editor || editor.isDestroyed) return undefined;
    const check = () => {
      let found = false;
      editor.state.doc.descendants((node) => {
        found ||= node.type.name === "table";
        return !found;
      });
      if (found) setHas(true);
    };
    check();
    // "transaction", not "update": a stored work is also put in without an update event.
    const changed = ({ transaction }: { transaction: { docChanged: boolean } }) => { if (transaction.docChanged) check(); };
    editor.on("transaction", changed);
    return () => { editor.off("transaction", changed); };
  }, [editor, has]);
  return has;
}

/**
 * The tools once loaded. A failed load is not kept: `retry` asks for the chunk again.
 * `onFail` says it to the student and drops the window that was asked for.
 */
export function useTableTools(editor: Editor | null, windowWanted: boolean, onFail: () => void) {
  const hasTable = useHasTable(editor);
  const [tools, setTools] = useState<TableTools | undefined>(() => loaded);
  const [attempt, setAttempt] = useState(0);
  const failed = useRef(onFail);
  failed.current = onFail;
  const wanted = hasTable || windowWanted;
  useEffect(() => {
    if (tools || !wanted) return undefined;
    let live = true;
    void loadTableTools().then(
      (module) => { if (live) setTools(module); },
      () => { if (live) failed.current(); },
    );
    return () => { live = false; };
  }, [wanted, tools, attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { tools, retry };
}
