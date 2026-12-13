"use client";

import { useEffect, useMemo, useState } from "react";
import { Dialog } from "@ductura/ui";

import { goToSignIn } from "@/client/api";
import {
  countWords, defaultFrom, loadComparison, loadVersions, submittedVersions,
  type N11Block, type N11Compare, type N11Port, type N11Version, type N11Versions,
} from "../../../../n11/model";
import { usporedbaMessages as text } from "./messages.hr";
import { changedCount, changes, onlyChanged, sections, type Change, type Section } from "./model";
import styles from "./usporedba.module.css";

export type UsporedbaProps = {
  readonly port: N11Port;
  readonly documentId: string;
  /** Link to the work (reading mode); "Otvori u radu" and "Cijeli rad" go here. */
  readonly workHref: string;
  readonly replayHref: string;
  readonly signInHref: string;
  /**
   * Optional write for "Označi pregledanim". Absent until the server has the route
   * (see the SRV list): the button is then not shown, nothing is pretended.
   */
  readonly onMarkReviewed?: (revision: number) => Promise<boolean>;
  /** The older version a link asked for (?v=); used only when it is one of the older submitted versions. */
  readonly initialFrom?: number;
  /**
   * The revision of the teacher's last review. No server read exists yet (see the SRV list), so without it
   * "Od zadnjeg pregleda" is pinned to the previous submitted version against the newest and says so.
   */
  readonly baseline?: number;
};

function Paragraphs({ list, workHref }: { list: readonly Section[]; workHref: string }) {
  return (
    <>
      {list.map((section, index) => (
        <section key={index} className={styles.chapter}>
          {section.title !== "" && <h2>{section.title}</h2>}
          {section.rows.map((row, at) => (
            <div key={at} className={styles.differ}>
              <p>
                {row.change === "unchanged" && row.text}
                {row.change === "added" && <ins>{row.text}</ins>}
                {row.change === "removed" && <del>{row.text}</del>}
                {row.change === "changed" && row.parts.map((part, k) => part.kind === "added" ? <ins key={k}>{part.text}</ins> : part.kind === "removed" ? <del key={k}>{part.text}</del> : <span key={k}>{part.text}</span>)}
              </p>
              <a className={styles.endmark} href={workHref} aria-label={text.openInWorkFor(section.title || text.untitled)}>{text.openInWork}</a>
            </div>
          ))}
        </section>
      ))}
    </>
  );
}

type Filter = "all" | "added" | "removed";
const keep = (c: Change, f: Filter): boolean => f === "all" || c.kind === f || (f !== "all" && c.kind === "changed");

/** The package's "Od zadnjeg pregleda" dialog, filled from the two newest submitted versions. */
export function UpdatesDialog({ open, list, from, to, known, workHref, onClose, onMarkReviewed }: {
  open: boolean; list: readonly Change[]; from: number; to: number; known: boolean; workHref: string; onClose: () => void; onMarkReviewed?: (revision: number) => Promise<boolean>;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [at, setAt] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const shown = useMemo(() => list.filter((c) => keep(c, filter)), [list, filter]);
  const current = shown[Math.min(at, shown.length - 1)];
  const count = (f: Filter): number => list.filter((c) => keep(c, f)).length;
  const pick = (f: Filter): void => { setFilter(f); setAt(0); };
  const mark = async (): Promise<void> => {
    if (onMarkReviewed === undefined) return;
    setNote((await onMarkReviewed(to)) ? text.markedReviewed : text.markFailed);
  };
  return (
    <Dialog open={open} title={text.updatesTitle} onClose={onClose} {...(note === text.markFailed ? { error: note } : {})}
      actions={<>
        <button type="button" className={styles.btn} onClick={onClose}>{text.close}</button>
        {onMarkReviewed !== undefined && <button type="button" className={`${styles.btn} ${styles.primary}`} onClick={() => void mark()}>{text.markReviewed}</button>}
      </>}>
      <p className={styles.fine}>{known ? text.updatesBaselineKnown : text.updatesBaselineNone}: {text.updatesRange(from, to)}</p>
      <div className={styles.pills} role="group" aria-label={text.filters}>
        {([["all", text.filterAll], ["added", text.filterAdded], ["removed", text.filterRemoved]] as const).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={filter === id} onClick={() => pick(id)}>{label} ({count(id)})</button>
        ))}
      </div>
      {current === undefined ? <p className={styles.fine}>{text.nothingHere}</p> : (
        <>
          <div className={styles.step}>
            <span>{text.step(shown.indexOf(current) + 1, shown.length)}, {current.chapter}</span>
            <span className={styles.stepbtns}>
              <button type="button" className={styles.btn} disabled={at <= 0} aria-label={text.previousChange} onClick={() => setAt(at - 1)}>&lsaquo;</button>
              <button type="button" className={styles.btn} disabled={at >= shown.length - 1} aria-label={text.nextChange} onClick={() => setAt(at + 1)}>&rsaquo;</button>
            </span>
          </div>
          <div className={styles.pair}>
            <section><b>{text.before(from)}</b><p>{current.before === "" ? text.paragraphMissingBefore : current.before}</p></section>
            <section><b>{text.after(to)}</b><p>{current.after === "" ? text.paragraphRemoved : current.after}</p></section>
          </div>
          <a className={styles.option} href={workHref}>{text.openInWork}</a>
          <details>
            <summary>{text.changeList(shown.length)}</summary>
            <div className={styles.list}>
              {shown.map((c, i) => (
                <button key={c.key} type="button" aria-current={c === current} onClick={() => setAt(i)}>
                  <span>{c.chapter}</span><small>{text.kinds[c.kind]}</small>
                </button>
              ))}
            </div>
          </details>
        </>
      )}
      {note === text.markedReviewed && <p role="status" className={styles.fine}>{note}</p>}
    </Dialog>
  );
}

/** Loads the comparison the dialog needs (baseline or previous version against the newest) while it is open. */
function UpdatesFor({ port, documentId, from, to, known, workHref, onClose, onMarkReviewed }: {
  port: N11Port; documentId: string; from: number; to: number; known: boolean; workHref: string; onClose: () => void; onMarkReviewed?: (revision: number) => Promise<boolean>;
}) {
  const [list, setList] = useState<readonly Change[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    void loadComparison(port, documentId, from, to).then((read) => {
      if (!live) return;
      if (read.kind === "ready") setList(changes(sections(read.blocks), text.untitled)); else setFailed(true);
    });
    return () => { live = false; };
  }, [port, documentId, from, to]);
  if (failed) return <Dialog open title={text.updatesTitle} onClose={onClose} error={text.compareError} actions={<button type="button" className={styles.btn} onClick={onClose}>{text.close}</button>} />;
  if (list === null) return <Dialog open title={text.updatesTitle} onClose={onClose}><p role="status" className={styles.fine}>{text.loadingComparison}</p></Dialog>;
  return <UpdatesDialog open list={list} from={from} to={to} known={known} workHref={workHref} onClose={onClose} {...(onMarkReviewed ? { onMarkReviewed } : {})} />;
}

function Result({ port, documentId, from, to, updatesFrom, known, workHref, signInHref, onMarkReviewed }: {
  port: N11Port; documentId: string; from: number; to: number; updatesFrom: number; known: boolean; workHref: string; signInHref: string; onMarkReviewed?: (revision: number) => Promise<boolean>;
}) {
  const [read, setRead] = useState<N11Compare | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [only, setOnly] = useState(false);
  const [updates, setUpdates] = useState(false);
  useEffect(() => {
    let live = true;
    setRead(null);
    void loadComparison(port, documentId, from, to).then((next) => {
      if (!live) return;
      if (next.kind === "signedOut") goToSignIn(signInHref);
      setRead(next);
    });
    return () => { live = false; };
  }, [port, documentId, from, to, attempt, signInHref]);

  const blocks: readonly N11Block[] = read?.kind === "ready" ? read.blocks : [];
  const all = useMemo(() => sections(blocks), [blocks]);
  if (read === null || read.kind === "signedOut") return <p role="status" className={`${styles.caption} ${styles.state}`}>{text.loadingComparison}</p>;
  if (read.kind !== "ready") {
    return (
      <div role="alert" className={styles.state}>
        <p>{read.kind === "notFound" ? text.notFound : text.compareError}</p>
        <button type="button" className={styles.option} onClick={() => setAttempt((n) => n + 1)}>{text.retry}</button>
      </div>
    );
  }
  const n = changedCount(all);
  const { added, removed } = countWords(read.blocks);
  return (
    <>
      <div className={styles.legend}>
        <span><del>{text.removed}</del> {text.removedFrom(from)}</span>
        <span><ins>{text.added}</ins> {text.addedIn(to)}</span>
      </div>
      <div className={styles.between}>
        <span>{text.changedParagraphs(n)}</span>
        <button type="button" className={styles.option} aria-pressed={only} onClick={() => setOnly(!only)}>{text.onlyDifferences}</button>
      </div>
      <p className={styles.words}>{text.words(added, removed)}. {text.wordsNote}</p>
      <button type="button" className={styles.option} onClick={() => setUpdates(true)}>{text.updatesTitle}</button>
      {n === 0 ? <p className={styles.caption} role="status">{text.noDifferences}</p> : <Paragraphs list={only ? onlyChanged(all) : all} workHref={workHref} />}
      {updates && <UpdatesFor port={port} documentId={documentId} from={updatesFrom} to={to} known={known} workHref={workHref} onClose={() => setUpdates(false)} {...(onMarkReviewed ? { onMarkReviewed } : {})} />}
    </>
  );
}

function Picker({ port, documentId, submitted, workHref, replayHref, signInHref, onMarkReviewed, initialFrom, baseline }: {
  port: N11Port; documentId: string; submitted: readonly N11Version[]; workHref: string; replayHref: string; signInHref: string; onMarkReviewed?: (revision: number) => Promise<boolean>; initialFrom?: number; baseline?: number;
}) {
  const older = submitted.slice(1).map((v) => v.revision);
  const [from, setFrom] = useState(initialFrom !== undefined && older.includes(initialFrom) ? initialFrom : defaultFrom(submitted));
  const newest = submitted[0];
  const known = baseline !== undefined && older.includes(baseline);
  if (newest === undefined || from === null) {
    return <div className={styles.state}><p className={styles.caption}>{text.empty}</p><a className={styles.option} href={replayHref}>{text.emptyAction}</a></div>;
  }
  return (
    <>
      <div className={`${styles.row} ${styles.wrap}`} role="group" aria-label={text.pairLabel}>
        {submitted.slice(1).map((v) => (
          <button key={v.revision} type="button" className={styles.option} aria-pressed={from === v.revision} onClick={() => setFrom(v.revision)}>{text.pair(v.revision, newest.revision)}</button>
        ))}
      </div>
      <Result key={`${from}:${newest.revision}`} port={port} documentId={documentId} from={from} to={newest.revision} updatesFrom={known && baseline !== undefined ? baseline : defaultFrom(submitted) ?? from} known={known} workHref={workHref} signInHref={signInHref} {...(onMarkReviewed ? { onMarkReviewed } : {})} />
    </>
  );
}

/** P3 "Usporedba": the newest submitted version against an older one, changed paragraphs word by word. */
export default function Usporedba({ port, documentId, workHref, replayHref, signInHref, onMarkReviewed, initialFrom, baseline }: UsporedbaProps) {
  const [read, setRead] = useState<N11Versions | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setRead(null);
    void loadVersions(port, documentId).then((next) => {
      if (!live) return;
      if (next.kind === "signedOut") goToSignIn(signInHref);
      setRead(next);
    });
    return () => { live = false; };
  }, [port, documentId, attempt, signInHref]);
  const pending = read === null || read.kind === "signedOut";
  return (
    <article className={styles.sheet} aria-label={text.region}>
      <div className={styles.eyebrow}><em aria-hidden="true" />{text.eyebrow}</div>
      <h1 className={styles.title}>{text.title}</h1>
      {pending && <p role="status" className={`${styles.caption} ${styles.state}`}>{text.loadingVersions}</p>}
      {read?.kind === "unavailable" && (
        <div role="alert" className={styles.state}>
          <p>{text.versionsError}</p>
          <button type="button" className={styles.option} onClick={() => setAttempt((n) => n + 1)}>{text.retry}</button>
        </div>
      )}
      {read?.kind === "ready" && (
        <Picker key={documentId} port={port} documentId={documentId} submitted={submittedVersions(read.versions)} workHref={workHref} replayHref={replayHref} signInHref={signInHref} {...(onMarkReviewed ? { onMarkReviewed } : {})} {...(initialFrom !== undefined ? { initialFrom } : {})} {...(baseline !== undefined ? { baseline } : {})} />
      )}
    </article>
  );
}
