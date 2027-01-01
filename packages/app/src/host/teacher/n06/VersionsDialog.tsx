"use client";

import { HIDDEN_TIME } from "@/client/hidden-time";
import { useEffect, useMemo, useRef, useState } from "react";
import { pinReplay } from "../../shared/replay-entry/entry";
import { ComparisonReader } from "../n11/ComparisonReader";
import { goToSignIn } from "@/client/api";
import { countHr } from "../../../../../../src/lib/i18n/hr";
import { useRegion } from "../../settings/region/use-region";
import { diffRows, loadComparison, submittedVersions, type N11Compare, type N11Version } from "../n11/model";
import { n11Port } from "../n11/port";
import { n11Messages as t } from "../n11/messages.hr";
import { nextCountPair, versionCounts } from "./version-counts";
import type { HandIn } from "./model";
import { Icon } from "./StudioIcons";
import { SavedPoints } from "./SavedPoints";
import { SubmissionRounds } from "./SubmissionRounds";
import { ReviewDialog } from "./ReviewDialogs";
import s from "./review-dialogs.module.css";

type Pair = { from: number; to: number; compare: boolean };

function SubmissionDate({ at, words }: { at: string | null; words?: number | null }) {
  const region = useRegion("hr");
  const counted = words == null ? null : countHr(words, "riječ", "riječi", "riječi") + " u odlomcima";
  if (at === null) return <span>{HIDDEN_TIME}{counted && <small>{counted}</small>}</span>;
  const date = region.date(at);
  const full = region.dateTime(at);
  const summary = counted ?? full.slice(date.length).trim();
  return <time dateTime={at} title={full}>{date}{summary && <small>{summary}</small>}</time>;
}

export function LiveHistoryDialog({ documentId, assignmentId, workHref, versions, close, sessions }: {
  documentId: string; assignmentId: string; workHref: string; versions: readonly N11Version[]; close: () => void; sessions: () => void;
}) {
  const [history, setHistory] = useState(false);
  if (history) return <SubmissionRounds key={assignmentId + ":" + documentId} documentId={documentId} assignmentId={assignmentId}
    close={close} back={() => setHistory(false)} />;
  const submitted = submittedVersions(versions);
  const replay = workHref + "/reprodukcija";
  return <ReviewDialog title="Povijest rada" close={close}>
    <div className={s.historyActions}>
      <button type="button" onClick={() => setHistory(true)}><Icon name="file" />Sve predaje</button>
      <button type="button" onClick={sessions}><Icon name="layers" />Sesije pisanja</button>
      <a href={replay}><Icon name="play" />Reprodukcija</a>
    </div>
    {submitted.length > 0 ? <>
      <h3 className={s.historyTitle}>Predane verzije</h3>
      {submitted.map(v => <a key={v.revision} className={s.versionRow} href={pinReplay(replay, v.revision)}>
        <Icon name="play" /><b>V{v.revision}</b><SubmissionDate at={v.savedMinute} />
        <Icon name="right" size={16} />
      </a>)}
    </> : <p className={s.hint}>Otvoren je radni nacrt. Sesije prikazuju kako je nastajao.</p>}
    <SavedPoints documentId={documentId} />
  </ReviewDialog>;
}

type ReadPair = (from: number, to: number) => Promise<N11Compare>;

// The dialog is keyed by work and receipt. Keep at most one comparison in memory,
// share its pending request with the reader and release failures for manual retry.
function useComparisons(documentId: string, latest: number, revisions: string, active: boolean, hasCurrent: boolean) {
  const rows = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState<number[]>([]);
  const [counts, setCounts] = useState<ReadonlyMap<number, number | null>>(new Map());
  const read = useMemo<ReadPair>(() => {
    let last: { from: number; to: number; promise: Promise<N11Compare> } | undefined;
    return (from, to) => {
      if (last?.from === from && last.to === to) return last.promise;
      const promise: Promise<N11Compare> = loadComparison(n11Port, documentId, from, to).then((result) => {
        if (result.kind !== "ready" && last?.promise === promise) last = undefined;
        return result;
      });
      last = { from, to, promise };
      return promise;
    };
  }, [documentId]);

  useEffect(() => {
    if (!active || !rows.current) return;
    const buttons = Array.from(rows.current.querySelectorAll<HTMLButtonElement>("[data-revision]"));
    const observer = new IntersectionObserver((entries) => {
      const shown = entries.filter(e => e.isIntersecting).map(e => Number(e.target.getAttribute("data-revision")));
      if (shown.length) setVisible((previous) => [...new Set([...previous, ...shown])]);
    });
    buttons.forEach((b) => observer.observe(b));
    return () => observer.disconnect();
  }, [active, revisions]);

  // Hold a selected pair until its request settles, even if more rows scroll into view.
  const [pending, setPending] = useState<{ from: number; to: number } | null>(null);
  useEffect(() => {
    if (active && !pending) setPending(nextCountPair(visible, latest, counts, hasCurrent));
  }, [active, pending, visible, latest, counts, hasCurrent]);
  useEffect(() => {
    if (!pending) return;
    const { from, to } = pending;
    let live = true;
    void read(from, to).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") { goToSignIn(window.location.pathname); return; }
      const totals = result.kind === "ready" ? versionCounts(result.blocks) : null;
      setPending(null);
      setCounts((current) => {
        const updated = new Map(current);
        updated.set(from, totals?.before ?? null);
        if (totals || !updated.has(to)) updated.set(to, totals?.after ?? null);
        return updated;
      });
    });
    return () => { live = false; };
  }, [pending, read]);
  return { rows, counts, read };
}

// The comparison contains every block in order. The earlier text excludes all additions.
// Never replace the live reader or attach comments to the earlier revision.
function EarlierText({ readPair, pair }: { readPair: ReadPair; pair: Pair }) {
  const [read, setRead] = useState<N11Compare | null>(null);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let current = true;
    void readPair(pair.from, pair.to).then(result => {
      if (!current) return;
      if (result.kind === "signedOut") goToSignIn(window.location.pathname);
      else setRead(result);
    });
    return () => { current = false; };
  }, [readPair, pair, attempt]);
  if (!read) return <p role="status">{t.loadingComparison}</p>;
  if (read.kind !== "ready") return <div role="alert">
    <p>{read.kind === "notFound" ? t.notFound : t.compareError}</p>
    <button onClick={() => { setRead(null); retry(attempt + 1); }}>{t.retry}</button>
  </div>;
  if (pair.compare) return <ComparisonReader rows={diffRows(read.blocks)} from={pair.from} to={pair.to} paper={s.edition!} />;
  return <article className={s.edition}>
    {read.blocks.filter(b => b.change !== "added").map((b, i) => b.kind === "heading"
        ? <h3 key={i}>{b.text}</h3> : <p key={i}>{b.kind === "bulletItem" && "• "}{b.text}</p>)}
  </article>;
}

export default function VersionsDialog({ receipt, documentId, assignmentId, replayHref, versions, edition, currentWords, close, facts }: {
  assignmentId: string; replayHref: string; currentWords?: number; edition?: number | "live" | null;
  receipt: HandIn; documentId: string; versions: readonly N11Version[];
  close: () => void; facts: () => void;
}) {
  const list = submittedVersions([...versions.filter(v => v.revision < receipt.version),
    {kind: "submission", revision: receipt.version, savedMinute: receipt.submittedAt}]);
  const region = useRegion("hr");
  const [history, setHistory] = useState(false);
  const [choose, setChoose] = useState(false);
  const [from, setFrom] = useState<number | null>(null);
  const [to, setTo] = useState(receipt.version);
  const [pair, setPair] = useState<Pair | null>(null);
  const older = from ?? list[1]?.revision;
  const { rows, counts, read } = useComparisons(documentId, receipt.version, list.map(v => v.revision).join(","), !history && !choose && !pair, currentWords !== undefined);
  if (history) return <SubmissionRounds key={assignmentId + ":" + documentId} documentId={documentId} assignmentId={assignmentId}
    close={close} back={() => setHistory(false)} />;
  const title = pair ? (pair.compare ? "V" + pair.from + " i V" + pair.to : "Verzija " + pair.from)
    : choose ? "Usporedi predane verzije" : "Predane verzije";
  const options = (rows: readonly N11Version[]) => rows.map(v =>
    <option key={v.revision} value={v.revision}>Verzija {v.revision}, {v.savedMinute === null ? HIDDEN_TIME : region.dateTime(v.savedMinute)}</option>);
  return <ReviewDialog key={title} title={title} wide={!!pair} close={close}>
    {pair ? <>
      <button className={s.jump} onClick={() => setPair(null)}>‹ {pair.compare ? "Odaberi verzije" : "Predane verzije"}</button>
      <EarlierText readPair={read} pair={pair} />
    </> : choose && older !== undefined ? <>
      <p className={s.hint}>Razlike prikazujemo od starije prema novijoj verziji.</p>
      <label>Starija verzija<select value={older} onChange={e => setFrom(Number(e.target.value))}>{options(list.slice(1))}</select></label>
      <label>Novija verzija<select value={to} onChange={e => setTo(Number(e.target.value))}>{options(list.slice(0,-1))}</select></label>
      {older >= to && <p role="alert">Odaberi stariju verziju prije novije.</p>}
      <footer><button onClick={() => setChoose(false)}>Natrag</button>
        <button className={s.primary} disabled={older >= to} onClick={() => setPair({from: older, to, compare: true})}>Usporedi</button></footer>
    </> : <>
      <div className={s.historyActions}>
        <button type="button" onClick={() => setHistory(true)}><Icon name="file" />Sve predaje</button>
        {list.length > 1 && <button type="button" onClick={() => setChoose(true)}>
          <Icon name="compare" />Usporedi verzije</button>}
        <a href={pinReplay(replayHref, receipt.version)}><Icon name="play" />Reprodukcija V{receipt.version}</a>
      </div>
      {edition === "live" && <p>Otvoren je radni nacrt. Posljednja potvrda odnosi se na V{receipt.version}.</p>}
      {typeof edition === "number" && edition !== receipt.version &&
        <p>Prikazana je verzija V{edition}. Posljednja potvrda odnosi se na V{receipt.version}.</p>}
      <h3 className={s.historyTitle}>Povijest predaja</h3>
      <div ref={rows}>{list.map(v => <button className={s.versionRow} key={v.revision} data-revision={v.revision} aria-current={v.revision === edition}
        onClick={() => v.revision === receipt.version ? close() : setPair({from:v.revision, to:receipt.version, compare:false})}>
        <Icon name="file" size={18} /><b>V{v.revision}</b><SubmissionDate at={v.savedMinute}
          words={v.revision === receipt.version ? currentWords ?? counts.get(v.revision) : counts.get(v.revision)} />
        {v.revision === edition ? <Icon name="check" size={18} /> : v.revision !== receipt.version ? <Icon name="right" size={16} /> : <Icon name="close" size={16} />}
      </button>)}</div>
      <SavedPoints documentId={documentId} />
      <p className={s.hint}>Komentari ostaju uz otvoreni rad. Broj riječi obuhvaća odlomke bez naslova.</p>
      <footer><button onClick={facts}>Podaci o radu</button></footer>
    </>}
  </ReviewDialog>;
}
