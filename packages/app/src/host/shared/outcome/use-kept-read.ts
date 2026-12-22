import { useCallback, useEffect, useRef, useState } from "react";

/**
 * A read that is repeated after a write. When the repeated read fails, the last good answer stays on the page and
 * `rereadFailed` says it may be old, so neither the outcome of the write nor the person's entry is lost.
 * `formKey` changes only when a read arrives after `saved()`: a form keyed by it starts again from what was saved,
 * and keeps the draft in every other case (a 409, a failed reread). `settle(id)` marks an item the server has already
 * decided on: until a fresh list arrives, `isSettled(id)` lets the page leave out an action that was just done. `load` must be stable (useCallback or module level).
 */
export function useKeptRead<R extends { readonly kind: string }>(load: () => Promise<R>) {
  const [read, setRead] = useState<R | { readonly kind: "loading" }>({ kind: "loading" });
  const [rereadFailed, setRereadFailed] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<readonly string[]>([]);
  const shown = useRef(false);
  const written = useRef(false);

  useEffect(() => {
    let active = true;
    void load().then((result) => {
      if (!active) return;
      if (result.kind === "unavailable" && shown.current) { setRereadFailed(true); return; }
      shown.current = result.kind === "ready";
      setRereadFailed(false);
      setSettled([]);
      setRead(result);
      if (result.kind === "ready" && written.current) { written.current = false; setFormKey((n) => n + 1); }
    });
    return () => { active = false; };
  }, [load, attempt]);

  const reload = useCallback(() => {
    if (!shown.current) setRead({ kind: "loading" });
    setAttempt((n) => n + 1);
  }, []);
  const saved = useCallback(() => { written.current = true; reload(); }, [reload]);
  /** An answer to a write that also settles the read, such as an expired sign-in. */
  const replace = useCallback((result: R) => { shown.current = result.kind === "ready"; setRead(result); }, []);
  const settle = useCallback((id: string) => setSettled((ids) => [...ids, id]), []);
  const isSettled = (id: string) => settled.includes(id);
  return { read, rereadFailed, formKey, reload, saved, replace, settle, isSettled };
}
