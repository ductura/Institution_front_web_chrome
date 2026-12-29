"use client";

// WEB-V21-KOD-POKRETANJE: „Pokreni testove” uz blok koda (jezik javascript) i prikaz rezultata samo studentu.
// `CodeRunMount` čita testove zadatka (port), daje bloku akciju preko plugina `codeViewPlugin` i otvara dijalog s
// rezultatom po testu. Ništa se ne šalje, ne zapisuje i ne pokazuje nastavniku.
import { useLocalEditor } from "@/components/editor/LocalDocument";
import { Button, Dialog } from "@ductura/ui";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { codeViewKey, codeViewPlugin, type CodeBlockActions, type CodeBlockInfo } from "../code-block/code-view.ts";
import { codeRunHr as t } from "./messages.hr.ts";
import { readCodeTests, type CodeTestsRead, type ReadCodeTests } from "./port.ts";
import { RUN_TIMEOUT_MS, countPassed, show, type CodeTest, type RunOutcome } from "./runner.ts";
import { runInFrame } from "./runner-frame.ts";

type Shown = { state: "running" } | { state: "done"; revisionNo: number; tests: readonly CodeTest[]; outcome: RunOutcome } | { state: "unavailable" };

/** What the dialog holds for one run (exported for the DOM test). */
export function CodeRunResult({ shown, onClose, onRetry }: { shown: Shown | null; onClose: () => void; onRetry: () => void }) {
  if (!shown) return null;
  const outcome = shown.state === "done" ? shown.outcome : null;
  const error = shown.state === "unavailable" ? t.unavailable : outcome?.kind === "failed" ? t.frameFailed : outcome?.kind === "missing-solve" ? t.missingSolve : undefined;
  return (
    <Dialog sheet open title={t.title} onClose={onClose} error={error}
      actions={error && shown.state !== "running" ? <Button type="button" tone="quiet" onClick={onRetry}>{t.retry}</Button> : undefined}>
      <p>{t.notice}</p>
      {shown.state === "done" && <p>{t.revision(shown.revisionNo)}</p>}
      {error && <p>{t.retryNote}</p>}
      {shown.state === "unavailable" && <p>{t.unknownRevision}</p>}
      {shown.state === "running" ? <p role="status">{t.running}</p> : null}
      {shown.state === "done" && outcome?.kind === "results" ? (
        <>
          <p role="status">{t.summary(countPassed(outcome.results), outcome.results.length)}</p>
          <ul>
            {outcome.results.map((r, i) => (
              <li key={r.id}>
                <strong>{shown.tests[i]!.title}</strong>: {t.status[r.status]}
                <div>{t.input}: <code>{show(shown.tests[i]!.input)}</code></div>
                {r.status === "failed" ? <><div>{t.expected}: <code>{show(shown.tests[i]!.expected)}</code></div><div>{t.actual}: <code>{show(r.actual)}</code></div></> : null}
                {r.status === "timeout" ? <div>{t.timedOut(RUN_TIMEOUT_MS / 1000)}</div> : null}
                {r.status === "error" && r.message ? <div>{t.errorIn} <code lang="en">{r.message}</code></div> : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </Dialog>
  );
}

/** Mounted next to the toolbar: gives javascript blocks the „Pokreni testove” action and shows the result. */
export function CodeRunMount({ assignmentId, read = readCodeTests, readTests, runner = runInFrame }: {
  assignmentId: string; read?: typeof readCodeTests; readTests?: ReadCodeTests; runner?: typeof runInFrame;
}) {
  const editor = useLocalEditor();
  const [loaded, setLoaded] = useState<CodeTestsRead | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const last = useRef<CodeBlockInfo | null>(null);
  const token = useRef(0);

  const load = useCallback(async (mine: number) => {
    const result = await read(assignmentId, readTests);
    if (mine === token.current) setLoaded(result);
    return result;
  }, [assignmentId, read, readTests]);
  // A read and its runner belong to one editor and one assignment. Invalidate
  // both before a late answer can replace the next revision or reopen a dialog.
  useLayoutEffect(() => {
    last.current = null;
    setLoaded(null);
    setShown(null);
    void load(++token.current);
    return () => { token.current += 1; };
  }, [editor, load]);

  const run = useCallback(async (block: CodeBlockInfo, from: CodeTestsRead | null) => {
    last.current = block;
    const mine = ++token.current;
    setShown({ state: "running" });
    const current = from?.kind === "ready" ? from : await load(mine);
    if (mine !== token.current) return;
    if (current.kind !== "ready") { setShown({ state: "unavailable" }); return; }
    const outcome = await runner(block.code, current.tests);
    if (mine === token.current) setShown({ state: "done", revisionNo: current.revisionNo, tests: current.tests, outcome });
  }, [load, runner]);

  const active = useRef<CodeBlockActions | null>(null);
  const actions: CodeBlockActions = useMemo<CodeBlockActions>(() => (block) => {
    if (block.language !== "javascript" || !loaded || loaded.kind === "none") return [];
    return [{ id: "run-tests", label: t.run, run: () => { if (active.current === actions) void run(block, loaded); } }];
  }, [loaded, run, editor]);

  useLayoutEffect(() => {
    active.current = actions;
    return () => { active.current = null; };
  }, [actions, editor]);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    // The toolbar registers the same plugin without actions; this replaces it with one that has them.
    editor.unregisterPlugin(codeViewKey);
    editor.registerPlugin(codeViewPlugin(() => actions));
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(codeViewKey); };
  }, [editor, actions]);

  return <CodeRunResult shown={shown} onClose={() => { token.current += 1; setShown(null); }}
    onRetry={() => { if (last.current) void run(last.current, null); }} />;
}
