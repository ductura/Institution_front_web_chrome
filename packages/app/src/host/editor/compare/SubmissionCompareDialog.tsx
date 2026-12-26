"use client";

// ED-OGL-26: the sample's `compare` and `showDiff` (ogledni-rad review.js): two confirmed submissions, "Prije" and "Poslije", and the list
// of changed paragraphs with the deleted and the added words. Ours on top of it: the arrows between changes, the counts, the two whole
// sheets side by side and the way to the replay. Nothing here writes.
import { useEffect, useMemo, useRef, useState } from "react";

import { requestWorkHistory, workHistoryOffered } from "../../../../../../src/components/editor/commands/work-history-event.ts";
import { readComparison, type Comparison, type ComparisonApi, type Read } from "../../../../../../src/components/editor/diff/comparison-read.ts";
import { comparisonHr } from "../../../../../../src/components/editor/diff/messages.hr.ts";
import { SideBySide } from "../../../../../../src/components/editor/diff/SideBySide.tsx";
import { OglIcon as OglGlyphIcon } from "../../../../../../src/components/editor/ogl-dialog/parts.tsx";
import {
  OglButton, OglEmpty, OglEntry, OglField, OglIcon, OglIconButton, OglModal, OglNote, oglStyles as o,
} from "../../../../../../src/components/editor/ogl-modal/OglModal.tsx";
import { useSheetTheme } from "../../../../../../src/components/shell/useSheetTheme.ts";
import { countWords } from "../../teacher/n11/model";
import type { WordPart } from "../../shared/text-diff/word-diff";
import { workHistoryHr } from "../work-history/messages.hr";
import { submissionCompareHr as t } from "./messages.hr";
import { changedParagraphs, readSubmissions, type Submission, type SubmissionsRead } from "./submissions";
import s from "./SubmissionCompare.module.css";

/** The most changed paragraphs drawn at once, so the comparison of a long work stays light. */
export const CHANGES_AT_ONCE = 50;

function Marked({ parts }: { parts: readonly WordPart[] }) {
  return parts.map(({ kind, text }, i) => kind === "same" ? text
    : kind === "removed" ? <del key={i}><span className={s.hidden}>{comparisonHr.removedMark}</span>{text}</del>
      // The sample's space between the deleted and the added words.
      : <span key={i}>{parts[i - 1]?.kind === "removed" ? " " : null}<ins><span className={s.hidden}>{comparisonHr.addedMark}</span>{text}</ins></span>);
}

function Failure({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <>
      <p className={o.note} role="alert">{text}</p>
      {onRetry ? <OglButton kind="soft" onClick={onRetry}>{comparisonHr.retry}</OglButton> : null}
    </>
  );
}

function Changes({ comparison, from, to }: { comparison: Comparison; from: Submission; to: Submission }) {
  const changes = useMemo(() => changedParagraphs(comparison.blocks), [comparison]);
  const words = useMemo(() => countWords(comparison.blocks), [comparison]);
  const [index, setIndex] = useState(0);
  const [side, setSide] = useState(false);
  const paper = useSheetTheme();
  const list = useRef<HTMLOListElement>(null);
  const opener = useRef<HTMLSpanElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current) list.current?.querySelector("[aria-current]")?.scrollIntoView?.({ block: "start" });
  }, [index]);

  if (!changes.length) return <OglEmpty><span role="status">{t.same}</span></OglEmpty>;
  const go = (next: number) => { moved.current = true; setIndex((next + changes.length) % changes.length); };
  const first = Math.floor(index / CHANGES_AT_ONCE) * CHANGES_AT_ONCE;
  const end = Math.min(first + CHANGES_AT_ONCE, changes.length);
  return (
    <>
      <div className={`${o.flex} ${o.between} ${s.bar}`}>
        <OglIconButton icon="ArrowLeft" label={t.previous} onClick={() => go(index - 1)} />
        <b role="status">{t.place(index + 1, changes.length)}</b>
        <OglIconButton icon="ArrowRight" label={t.next} onClick={() => go(index + 1)} />
      </div>
      <ol ref={list} className={s.changes} aria-label={t.list}>
        {changes.slice(first, end).map((parts, i) => (
          <li key={first + i} aria-current={first + i === index ? "true" : undefined}>
            <div className={o.preview} data-sheet-theme={paper}><Marked parts={parts} /></div>
          </li>
        ))}
      </ol>
      {end < changes.length
        ? <OglButton kind="soft" onClick={() => go(end)}>{t.more(end + 1, Math.min(end + CHANGES_AT_ONCE, changes.length))}</OglButton> : null}
      <OglNote>{comparisonHr.added(words.added)}, {comparisonHr.removed(words.removed).toLocaleLowerCase("hr")}</OglNote>
      <span ref={opener}>
        <button type="button" className={o.soft} aria-haspopup="dialog" onClick={() => setSide(true)}><OglGlyphIcon name="Columns2" />{comparisonHr.sideBySide}</button>
      </span>
      {/* `data-ogl` gives the two sheets the sample's colour names, which this window reads from our tokens. */}
      {side ? <div data-ogl=""><SideBySide comparison={comparison} fromLabel={from.label} toLabel={to.label} onClose={() => {
        setSide(false);
        requestAnimationFrame(() => opener.current?.querySelector("button")?.focus());
      }} /></div> : null}
    </>
  );
}

function Pair({ client, documentId, from, to }: { client: ComparisonApi; documentId: string; from: Submission; to: Submission }) {
  const [read, setRead] = useState<Read<Comparison>>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    void readComparison(client, documentId, from.revision, to.revision).then((result) => { if (live) setRead(result); });
    return () => { live = false; };
  }, [client, documentId, from.revision, to.revision, attempt]);

  if (!read) return <p role="status">{comparisonHr.loadingComparison}</p>;
  if (read.kind === "signed-out") return <Failure text={workHistoryHr.signedOut} />;
  if (read.kind !== "ready") return <Failure text={read.kind === "not-found" ? comparisonHr.notFound : comparisonHr.compareError}
    onRetry={() => { setRead(undefined); setAttempt((n) => n + 1); }} />;
  return <Changes comparison={read.value} from={from} to={to} />;
}

function Choice({ client, documentId, submissions }: { client: ComparisonApi; documentId: string; submissions: readonly Submission[] }) {
  const [fromPick, setFrom] = useState(submissions.at(-2)!.revision);
  const [toPick, setTo] = useState(submissions.at(-1)!.revision);
  const from = submissions.find(({ revision }) => revision === fromPick) ?? submissions.at(-2)!;
  // The comparison goes from the earlier to the later one, so "Poslije" offers only what came after "Prije".
  const later = submissions.filter(({ revision }) => revision > from.revision);
  const to = later.find(({ revision }) => revision === toPick) ?? later.at(-1)!;
  const select = (value: number, choices: readonly Submission[], pick: (revision: number) => void) => (
    <select value={value} onChange={(event) => pick(Number(event.currentTarget.value))}>
      {choices.map(({ revision, label }) => <option key={revision} value={revision}>{label}</option>)}
    </select>
  );
  return (
    <>
      <div className={`${o.grid2} ${s.choices}`}>
        <OglField name={t.from}>{select(from.revision, submissions.slice(0, -1), setFrom)}</OglField>
        <OglField name={t.to}>{select(to.revision, later, setTo)}</OglField>
      </div>
      <Pair key={`${from.revision}:${to.revision}`} client={client} documentId={documentId} from={from} to={to} />
    </>
  );
}

export type SubmissionCompareDialogProps = {
  client: ComparisonApi;
  documentId: string;
  /** Tells whether the last submission is still waiting for its receipt. */
  assignmentId?: string;
  /** The page of the replay, for a work with fewer than two submissions. */
  replayHref?: string;
  onClose: () => void;
};

export function SubmissionCompareDialog({ client, documentId, assignmentId, replayHref, onClose }: SubmissionCompareDialogProps) {
  const [read, setRead] = useState<SubmissionsRead>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    void readSubmissions(documentId, assignmentId).then((result) => { if (live) setRead(result); });
    return () => { live = false; };
  }, [documentId, assignmentId, attempt]);

  const few = read?.kind === "ready" && read.submissions.length < 2;
  return (
    <OglModal title={few ? t.few : t.title} wide={!few} onClose={onClose}>
      {!read ? <p role="status">{t.loading}</p>
        : read.kind === "signedOut" ? <Failure text={workHistoryHr.signedOut} />
        : read.kind === "unavailable" ? <Failure text={comparisonHr.versionsError} onRetry={() => { setRead(undefined); setAttempt((n) => n + 1); }} />
        : <>
          {read.pending ? <OglNote>{t.pending}</OglNote> : null}
          {read.more ? <OglNote>{workHistoryHr.onlyNewest}</OglNote> : null}
          {few ? <>
            <OglEmpty><span role="status">{comparisonHr.empty}</span></OglEmpty>
            {workHistoryOffered() ? <OglEntry icon="History" title={t.history} onClick={() => { onClose(); requestAnimationFrame(() => { requestWorkHistory(); }); }} /> : null}
            {replayHref ? <a className={o.entry} href={replayHref}><OglGlyphIcon name="CirclePlay" /><span><b>{comparisonHr.replay}</b></span><OglIcon name="ChevronRight" size={15} /></a> : null}
          </> : <Choice client={client} documentId={documentId} submissions={read.submissions} />}
        </>}
    </OglModal>
  );
}
