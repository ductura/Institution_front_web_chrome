"use client";

// R-10: the comments of the work in the replay, each with its paragraph before and after the revision. The host reads them once;
// the replay is whole without them, and a failed read is said.
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import { listComments, type CommentThread, type ListOutcome } from "@/client/comments";
import type { ReplayGap, ReplayPlayerChange } from "@/client/replay-record/replay-player";

import { talksOf, type Talk } from "./comment-threads";
import { commentThreadMessages as t } from "./comment-threads.messages.hr";
import { KindIcon } from "./KindIcon";
import type { Histories } from "./video";
import panel from "./Panel.module.css";

type Value = { threads: readonly CommentThread[]; failed: boolean };
export type Talks = { talks: readonly Talk[]; failed: boolean };
const NONE: Value = { threads: [], failed: false };
const Threads = createContext<Value>(NONE);
const readThreads = (documentId: string, current: () => boolean): Promise<ListOutcome> => listComments(documentId, current);

export function CommentThreads({ documentId, current, read = readThreads, children }: {
  documentId: string; /** Whether the reader who opened the replay is still signed in. */ current: () => boolean; read?: typeof readThreads; children: ReactNode;
}) {
  const [state, setState] = useState<Value & { of: string }>({ ...NONE, of: documentId });
  useEffect(() => {
    let live = true;
    const done = (value: Value) => { if (live && current()) setState({ ...value, of: documentId }); };
    void read(documentId, current).then((r) => done(r.kind === "ok" ? { threads: r.threads, failed: false } : { threads: [], failed: true }), () => done({ threads: [], failed: true }));
    return () => { live = false; };
  }, [documentId, current, read]);
  // The comments of a work that is no longer open are never shown beside another.
  const value = useMemo(() => (state.of === documentId ? { threads: state.threads, failed: state.failed } : NONE), [state, documentId]);
  return <Threads.Provider value={value}>{children}</Threads.Provider>;
}

export function useTalks(changes: readonly ReplayPlayerChange[], gaps: readonly { gap: ReplayGap; beforeIndex: number }[], histories: Histories): Talks {
  const { threads, failed } = useContext(Threads);
  return useMemo(() => ({ talks: talksOf(threads, { changes, gaps, histories }), failed }), [threads, failed, changes, gaps, histories]);
}

/** The comments over the marks of the record, in the order they were written. */
export function PanelComments({ talks, failed, n, onJump }: Talks & { n: number | null; onJump: (index: number) => void }) {
  if (failed) return <p role="status" className={panel.lead}>{t.loadError}</p>;
  if (talks.length === 0) return null;
  return (
    <section className={panel.comments} aria-labelledby="rp-comments" data-rp-comments="">
      <h3 id="rp-comments" className={panel.wline}>{t.title}</h3>
      <ul className={panel.entries}>{talks.map((talk, i) => <Comment key={talk.id} talk={talk} number={i + 1} n={n} onJump={onJump} />)}</ul>
    </section>
  );
}

function Comment({ talk, number, n, onJump }: { talk: Talk; number: number; n: number | null; onJump: (index: number) => void }) {
  const { at, revised, passage, said: [first, ...replies] } = talk;
  if (first === undefined) return null;
  const head = <>
    <span className={panel.pin}><KindIcon name="comment" size={20} /></span>
    <strong>{t.by[first.role]}</strong>{" "}
    <span className={panel.number}>{t.state[talk.state]}</span>
  </>;
  const place = !talk.placed ? t.general : at === null ? t.unplaced : revised === null ? t.unchanged : passage === null ? t.same : passage === "gone" ? t.gone : null;
  return (
    <li className={`${panel.row} ${at !== null && at > 0 && n === at ? panel.chosen : ""}`}>
      {at === null || at === 0 ? <div className={panel.rowLink}>{head}</div>
        : <button type="button" className={panel.rowLink} title={t.goBefore} aria-current={n === at ? "step" : undefined} onClick={() => onJump(at)}>{head}</button>}
      <div className={panel.said}>
        <p>{first.text ?? t.deleted}</p>
        {replies.map((r) => <p key={r.id}><small>{t.reply[r.role]}:</small> {r.text ?? t.deleted}</p>)}
        {place !== null && <p className={panel.by}>{place}</p>}
        {passage !== null && passage !== "gone" && <details>
          <summary>{t.compare}</summary>
          <p className={panel.by}>{t.before}</p><p>{passage.lead}<del>{passage.removed}</del>{passage.tail}</p>
          <p className={panel.by}>{t.after}</p><p>{passage.lead}<ins>{passage.inserted}</ins>{passage.tail}</p>
        </details>}
        {revised !== null && <button type="button" className={panel.small} aria-label={t.of(t.goAfter, number)} onClick={() => onJump(revised)}>{t.goAfter}</button>}
      </div>
    </li>
  );
}
