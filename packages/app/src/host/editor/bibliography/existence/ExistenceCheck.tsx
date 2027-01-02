"use client";

// NOVO-1: the student asks, for the sources of the work, what the catalogues hold (./model). It runs only on the button,
// says before that what is sent and where, and keeps nothing: closing the window forgets the answer. FESB and FPZG ask
// students to check that a source exists before citing it. No share and no judgement of the work comes out of this.
import { useLayoutEffect, useMemo, useRef, useState } from "react";

import { OglIcon, OglNote, oglStyles as o } from "@/components/editor/ogl-dialog/parts";
import { createApi } from "../../../../../../../src/client/api";
import type { BibSource, CitePlace } from "../student/bibliography-model";
import styles from "../student/StudentBibliography.module.css";
import type { ExistenceRead } from "./contract";
import { existenceHr as t } from "./messages.hr";
import { checkLiterature, stateCounts, type LiteratureCheck, type ReferenceState } from "./model";
import { existenceQuery, queryKey } from "./query";

type View = { kind: "idle" } | { kind: "checking" } | LiteratureCheck;

/** What needs a look comes first; the rest keeps the order of the literature list. */
const rank = (state: ReferenceState) => (state.kind === "found" ? (state.retraction ? 0 : 3) : state.kind === "notFound" || state.kind === "weak" ? 1 : 2);

export function ExistenceCheck({ sources, places, onJump, criterion, check = (list, signal, memo) => checkLiterature(list, createApi(), { signal, memo }) }: {
  sources: readonly BibSource[];
  /** E12: where the work cites each source, so an entry that was not found can be looked at before submission. */
  places?: readonly CitePlace[];
  onJump?: (place: CitePlace) => void;
  /** The teacher's view: the rubric criterion about sources, named beside an entry that was not found; false when it is not open here. */
  criterion?: { title: string; open: () => boolean };
  check?: (sources: readonly BibSource[], signal: AbortSignal, memo: Map<string, ExistenceRead>) => Promise<LiteratureCheck>;
}) {
  const [view, setView] = useState<View>({ kind: "idle" });
  const running = useRef<AbortController | null>(null);
  const memo = useRef(new Map<string, ExistenceRead>());
  // An answer is about the sources as they were asked: a changed list or entry drops it.
  const asked = useMemo(() => JSON.stringify(sources.map((s) => { const q = existenceQuery(s.raw); return [s.id, q && queryKey(q)]; })), [sources]);
  useLayoutEffect(() => () => {
    running.current?.abort();
    running.current = null;
    memo.current.clear();
    setView({ kind: "idle" });
  }, [asked]);

  const run = async (resume = false) => {
    if (running.current) return;
    // A late answer may still write to its own map. Only the current run can publish it.
    const answers = resume ? new Map(memo.current) : new Map<string, ExistenceRead>();
    const own = new AbortController();
    running.current = own;
    setView({ kind: "checking" });
    const result = await check(sources, own.signal, answers);
    if (running.current !== own) return;
    running.current = null;
    memo.current = result.kind === "done" ? answers : new Map();
    setView(result.kind === "stopped" ? { kind: "idle" } : result);
  };
  const stop = () => { running.current?.abort(); running.current = null; memo.current.clear(); setView({ kind: "idle" }); };

  const states = view.kind === "done" ? view.states : null;
  const rows = states ? sources.flatMap((s) => { const state = states.get(s.id); return state ? [{ s, state }] : []; }).sort((a, b) => rank(a.state) - rank(b.state)) : [];
  return <div className={styles.content} data-existence="">
    <OglNote>{t.sends}</OglNote>
    <p className={o.note}>{t.cache}</p>
    <div className={styles.row}>
      {view.kind === "checking"
        ? <button type="button" className={o.quiet} onClick={stop}>{t.stop}</button>
        : <button type="button" className={o.soft} onClick={() => void run()}><OglIcon name="FileCheck2" />{states ? t.again : t.run}</button>}
      {rows.some(({ s, state }) => state.kind === "unchecked" && existenceQuery(s.raw)) &&
        <button type="button" className={o.quiet} onClick={() => void run(true)}>{t.resume}</button>}
    </div>
    <p role="status" className={o.note}>{view.kind === "checking" ? t.checking : view.kind === "signedOut" ? t.signedOut : states ? t.summary(stateCounts(states)) : ""}</p>
    {rows.length > 0 && <ul className={styles.list} aria-label={t.list}>
      {rows.map(({ s, state }) => <li key={s.id} className={styles.item}>
        <strong>{s.label}</strong>
        <span>{s.title}</span>
        <span>{t.state(state)}</span>
        {(state.kind === "found" || state.kind === "weak") && state.matchedTitle && state.matchedTitle !== s.title && <small>{t.matched(state.matchedTitle)}</small>}
        {(state.kind === "notFound" || state.kind === "weak") && places && <CitedAt places={places.filter((p) => p.sourceId === s.id)} onJump={onJump} />}
        {state.kind === "notFound" && criterion && <Criterion {...criterion} />}
        {state.kind === "found" && state.retraction && <span>{t.retraction(state.retraction.kind, state.retraction.noticeDoi)}</span>}
      </li>)}
    </ul>}
    {states && <p className={o.note}>{t.note}</p>}
  </div>;
}

function Criterion({ title, open }: { title: string; open: () => boolean }) {
  const [closed, setClosed] = useState(false);
  return <>
    <small>{t.criterion(title)}</small>
    <button type="button" className={styles.place} onClick={() => setClosed(!open())}>{t.openCriterion}</button>
    {closed && <small role="status">{t.criterionClosed}</small>}
  </>;
}

function CitedAt({ places, onJump }: { places: readonly CitePlace[]; onJump: ((place: CitePlace) => void) | undefined }) {
  return <>
    <small>{t.citedAt(places.length)}</small>
    {onJump && places.map((p) => <button key={p.index} type="button" className={styles.place} onClick={() => onJump(p)}>{p.sentence}</button>)}
  </>;
}
