"use client";

// ED-42: students compare the last two distinct submitted revisions in server order.
import { useEffect, useState } from "react";
import { Button, Tag } from "@ductura/ui";

import { createApi } from "../../../../../../src/client/api.ts";

import styles from "./comments.module.css";
import { commentsHr as t } from "./messages.hr";

export type MyChangeBlock = { readonly kind: string; readonly text: string; readonly change: "unchanged" | "removed" | "added" };
export type MyChangesSnapshot = {
  readonly fromRevision: number | null;
  readonly toRevision: number | null;
  readonly changed: boolean;
  readonly blocks: readonly MyChangeBlock[];
};
export type MyChangesRead =
  | { readonly kind: "ready"; readonly snapshot: MyChangesSnapshot }
  | { readonly kind: "signedOut" | "unavailable" };
export type ReadMyChanges = (workId: string) => Promise<MyChangesRead>;

type Call = ReturnType<typeof createApi>;

/** The real read over the generated client; a throw or a refusal is never shown as "no changes". */
export async function readMyChanges(workId: string, call: Call = createApi()): Promise<MyChangesRead> {
  try {
    const answer = await call("work.submitted-round.get", { params: { documentId: workId }, query: undefined, body: undefined });
    if (answer.ok) return validRound(answer.body) ? { kind: "ready", snapshot: answer.body } : { kind: "unavailable" };
    return { kind: answer.status === 401 ? "signedOut" : "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

function validRound({ fromRevision, toRevision, changed, blocks }: MyChangesSnapshot): boolean {
  if (toRevision !== null && toRevision < 1) return false;
  if (fromRevision === null) return !changed && blocks.length === 0;
  return fromRevision > 0 && toRevision !== null && fromRevision < toRevision
    && changed === blocks.some((block) => block.change !== "unchanged");
}

/** Only the blocks that changed are listed; the unchanged ones are counted, not repeated. */
export function changedBlocks(s: MyChangesSnapshot): { readonly shown: readonly (MyChangeBlock & { key: string })[]; readonly unchanged: number } {
  const shown = s.blocks.map((b, i) => ({ ...b, key: String(i) })).filter((b) => b.change !== "unchanged");
  return { shown, unchanged: s.blocks.length - shown.length };
}

export function MyChanges({ workId, read }: { workId: string; read: ReadMyChanges }) {
  const [state, setState] = useState<MyChangesRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setState(null);
    void read(workId)
      .then((answer) => { if (active) setState(answer); })
      .catch(() => { if (active) setState({ kind: "unavailable" }); });
    return () => { active = false; };
  }, [workId, read, attempt]);

  if (state === null) return <p role="status" className={styles.muted}>{t.myChangesLoading}</p>;
  if (state.kind !== "ready") {
    return (
      <>
        <p role="alert" className={styles.error}>{state.kind === "signedOut" ? t.signedOut : t.myChangesUnavailable}</p>
        {state.kind === "unavailable" && <Button tone="quiet" onClick={() => setAttempt((n) => n + 1)}>{t.myChangesRetry}</Button>}
      </>
    );
  }
  const { fromRevision, toRevision } = state.snapshot;
  if (toRevision === null) return <p>{t.myChangesNoSubmission}</p>;
  if (fromRevision === null) return <p>{t.myChangesOneSubmission(toRevision)}</p>;
  const { shown, unchanged } = changedBlocks(state.snapshot);
  return (
    <>
      <p className={styles.muted}>{t.myChangesRange(fromRevision, toRevision)}</p>
      {!state.snapshot.changed || shown.length === 0 ? <p>{t.myChangesNone}</p> : (
        <ol className={styles.list} aria-label={t.myChanges}>
          {shown.map((b) => (
            <li key={b.key} data-change={b.change} className={styles.printItem}>
              <Tag tone="accent">{b.change === "added" ? t.myChangesAdded : t.myChangesRemoved}</Tag>{" "}
              {b.change === "removed" ? <del>{b.text}</del> : <ins>{b.text}</ins>}
            </li>
          ))}
        </ol>
      )}
      {unchanged > 0 && <p className={styles.muted}>{t.myChangesUnchanged(unchanged)}</p>}
    </>
  );
}
