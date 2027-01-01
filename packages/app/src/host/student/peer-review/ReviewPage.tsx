"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button, RailArt } from "@ductura/ui";
import { StudentConfirmation } from "../StudentConfirmation";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import look from "../look/look.module.css";
import { ReviewIcon } from "../overview/ReviewIcon";
import { Marks, Denied, Lines, notAnswer } from "./Frame";
import { peerReviewText as t } from "./messages.hr";
import { dropDraft, keepDraft, keptDraft } from "./drafts";
import { fieldsOf, ReviewForm, writeField } from "./ReviewForm";
import { WorkPane } from "./WorkPane";
import css from "./Writing.module.css";
import { buildReview, dueLabel, EMPTY_DRAFT, passageOf, withPassage, type Draft, type TextError } from "./model";
import { readWork, sendReview, type Read, type SendOutcome, type WorkView } from "./read";

type Api = ReturnType<typeof createApi>;
const defaultCall = (): Api => createApi();

const FAILURE: Readonly<Record<Exclude<SendOutcome["kind"], "done" | "signedOut">, string>> = {
  conflict: t.moderation.conflict, closed: t.errors.closed, alreadyReviewed: t.errors.alreadyReviewed, notFound: t.errors.notFound, invalid: t.errors.invalid, unknown: t.errors.unknown,
};

/**
 * Student: "Recenzija rada" (WEB-V19-RECENZIJA-STUDENT, over student.peer-review-work.get and
 * student.peer-review.post). The anonymised text of the allocated work and one field per rubric of the teacher,
 * and an optional general comment. The page has no field, link or text that leads to the author. A review is sent
 * after a confirmation. A returned review starts a revision tied to the previous id. A note of success
 * follows only the server's answer. On an unknown outcome the draft stays and the student is told to check the
 * list before trying again. `call` is for tests.
 */
type Props = { assignmentId: string; taskId: string; call?: () => Api;
  /** The page it was opened over ("Moje recenzije"): what the list already knows, and the way back to it. */
  from?: { title: string; line: string; dueAt: string; back: (sent: boolean) => void } };

export default function ReviewPage(props: Props) {
  return <ReviewWork key={props.taskId} {...props} />;
}

const WIDTH = { usual: 55, least: 45, most: 65 };

function ReviewWork({ assignmentId, taskId, call = defaultCall, from }: Props) {
  const { base } = useHost();
  const here = appHref(base, `/student/zadatak/${encodeURIComponent(assignmentId)}/recenzija-radova/rad/${encodeURIComponent(taskId)}`);
  const list = appHref(base, `/student/zadatak/${encodeURIComponent(assignmentId)}/recenzija-radova`);
  const [read, setRead] = useState<Read<WorkView> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const original = useRef<Draft>(EMPTY_DRAFT);
  const [open, setOpen] = useState<string[]>([]);
  const [fields, setFields] = useState<Readonly<Record<string, TextError>>>({});
  const [note, setNote] = useState<{ tone: "status" | "alert"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const [sent, setSent] = useState(false);
  const [stale, setStale] = useState(false);
  const [wide, setWide] = useState(false);
  const [pane, setPane] = useState(1);
  const [width, setWidth] = useState(WIDTH.usual);
  const columns = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    void readWork(call(), taskId).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") goToSignIn(here);
      if (result.kind === "ok") {
        const { view } = result;
        original.current = view.moderated && view.moderation === "returned" ? {
          byRubric: Object.fromEntries((view.byRubric ?? []).map(r => [r.key, r.text])),
          general: view.general ?? "",
        } : EMPTY_DRAFT;
        setDraft(keptDraft(taskId + (view.reviewId ?? "")) ?? original.current);
        setOpen(view.rubrics[0] ? ["r:" + view.rubrics[0].key] : ["general"]);
      }
      setRead(result);
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, taskId]);
  const retry = useCallback(() => { setRead(null); setAttempt((n) => n + 1); }, []);
  const changed = !sent && draft !== original.current;
  useEffect(() => {
    if (!changed) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [changed]);

  if (read?.kind === "denied") return <Denied />;
  const late = !!from && Date.parse(from.dueAt) < Date.now();
  const frame = (children: ReactNode, windows?: ReactNode) => {
    const screen = <div className={css.screen} onKeyDown={e => { if (from && e.key === "Escape") { e.stopPropagation(); if (wide) setWide(false); } }}>
      <header className={css.head}>
        {from ? <button type="button" autoFocus aria-label="Moje recenzije" title="Moje recenzije" onClick={() => from.back(sent)}><ReviewIcon name="back" /></button>
          : <a href={list} aria-label={t.backToList} title={t.backToList}><ReviewIcon name="back" /></a>}
        <div><h1>{from?.title ?? t.work.title}</h1><p>{from?.line ?? t.work.lead}</p></div>
        {from && Number.isFinite(Date.parse(from.dueAt)) && <small data-late={late || undefined}><RailArt name="calendar" />{(late ? t.work.late : t.work.due).replace("{date}", dueLabel(from.dueAt))}</small>}
      </header>
      {children}
    </div>;
    return <>{from ? screen : <div className={look.root}><div className={look.mz}>{screen}</div></div>}{windows}</>;
  };
  const pending = notAnswer(read, retry);
  if (pending !== null || read === null || read.kind !== "ok") return frame(pending);
  const work = read.view;
  const m = t.moderation;
  const returned = work.moderated && work.moderation === "returned";
  const waiting = work.moderated && (work.moderation === "awaiting" || work.moderation === "approved");
  const closed = sent || waiting || (returned && !work.reviewId);
  const excerpts = work.document.blocks.filter(b => b.kind === "paragraph").map(b => b.text);
  const kept = taskId + (work.reviewId ?? "");
  const all = fieldsOf(work, draft);
  const linked = new Set(all.flatMap(f => passageOf(f.text, excerpts.length) ?? []));

  const change = (key: string, text: string) => { const next = writeField(draft, key, text); setDraft(next); keepDraft(kept, next); };
  function link(n: number) {
    const field = all.find(f => open.includes(f.key));
    if (!field || busy) return;
    change(field.key, withPassage(field.text, excerpts.length, passageOf(field.text, excerpts.length) === n ? null : n));
    setPane(1);
  }

  function ask() {
    if (busy || stale || waiting) return;
    setNote(null);
    const built = buildReview(work.rubrics, draft);
    if (!built.ok) {
      setFields(built.fields);
      const wrong = Object.keys(built.fields)[0];
      if (wrong) { setPreview(false); setOpen([wrong === "general" ? wrong : "r:" + wrong]); }
      setNote({ tone: "alert", text: built.error === "empty" ? (work.moderated ? m.required : t.errors.empty) : t.errors.invalid });
      return;
    }
    if (work.moderated && built.body.byRubric.length !== work.rubrics.length) {
      const missing = work.rubrics.find(r => !built.body.byRubric.some(x => x.key === r.key));
      if (missing) { setPreview(false); setOpen(["r:" + missing.key]); }
      setNote({ tone: "alert", text: m.required });
      return;
    }
    setFields({});
    if (preview) setConfirming(true); else setPreview(true);
  }

  async function send() {
    if (busy || stale || waiting || !confirming) return;
    const built = buildReview(work.rubrics, draft);
    if (!built.ok) { setConfirming(false); return; }
    setBusy(true);
    const body = returned && work.reviewId ? { ...built.body, previousReviewId: work.reviewId } : built.body;
    const outcome = await sendReview(call(), taskId, body);
    setBusy(false);
    setConfirming(false);
    if (outcome.kind === "signedOut") { goToSignIn(here); return; }
    if (outcome.kind === "done") { dropDraft(kept); setSent(true); setNote({ tone: "status", text: work.moderated ? m.submitted : t.work.sent }); return; }
    if (outcome.kind === "conflict") setStale(true);
    setPreview(false);
    setNote({ tone: "alert", text: FAILURE[outcome.kind] });
  }
  const resize = (next: number) => setWidth(Math.min(WIDTH.most, Math.max(WIDTH.least, Math.round(next))));

  return frame(
    <>
      {note !== null && (note.tone === "alert" ? <p role="alert" className={css.alert}>{note.text}</p> : <p role="status" className={css.said}>{note.text}</p>)}
      {waiting && <p role="status" className={css.said}>{work.moderation === "awaiting" ? m.submitted : m.approved}</p>}
      {returned && !work.reviewId && <p role="alert" className={css.alert}>{m.conflict}</p>}
      <div className={css.work} data-pane={pane} data-wide={wide || closed || undefined}>
        {!closed && <>
          <div className={css.meta}>
            {returned && work.reason && <details open><summary>{m.reason}</summary><Lines text={work.reason} /></details>}
            <small role="status">{changed || returned ? t.work.kept : ""}</small>
          </div>
          <div className={css.panes} role="group" aria-label={t.work.title}>{[t.work.paper, t.work.formTitle].map((name, i) =>
            <button type="button" key={name} aria-pressed={pane === i} onClick={() => setPane(i)}>{name}</button>)}</div>
        </>}
        <div ref={columns} className={css.columns} style={{ "--ratio": width + "%" } as React.CSSProperties}>
          <WorkPane work={work} wide={wide} onWide={() => setWide(!wide)} linked={linked} onLink={closed || preview ? undefined : link} />
          {!closed && <>
            <div role="separator" tabIndex={0} aria-label={t.work.width} aria-orientation="vertical" aria-valuenow={width} aria-valuemin={WIDTH.least} aria-valuemax={WIDTH.most}
              className={css.split} onDoubleClick={() => setWidth(WIDTH.usual)}
              onKeyDown={e => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); resize(width + (e.key === "ArrowLeft" ? -2 : 2)); } }}
              onPointerDown={e => { e.currentTarget.setPointerCapture?.(e.pointerId); }}
              onPointerMove={e => {
                const box = columns.current?.getBoundingClientRect();
                if (box && e.currentTarget.hasPointerCapture?.(e.pointerId)) resize(100 * (e.clientX - box.left) / box.width);
              }} />
            <ReviewForm fields={all} excerpts={excerpts} moderated={!!work.moderated} open={open} setOpen={setOpen} change={change} errors={fields}
              busy={busy} stale={stale} preview={preview} setPreview={setPreview} onSubmit={ask} changed={changed} onReset={() => setDiscarding(true)}
              notice={<>{work.moderated && m.info}{late && <strong>{m.late}</strong>}</>} />
          </>}
        </div>
      </div>
      {closed && <p>{from ? <button type="button" className={css.primary} data-testid="back-to-list" onClick={() => from.back(sent)}>{t.backToList}</button>
        : <a className={css.primary} href={list} data-testid="back-to-list">{t.backToList}</a>}</p>}
      <Marks />
    </>,
    <>
      <StudentConfirmation open={confirming} title={work.moderated ? m.confirm : t.work.confirmTitle} onClose={() => { if (!busy) setConfirming(false); }} dismissible={!busy}
        actions={(
          <>
            <Button tone="quiet" disabled={busy} onClick={() => setConfirming(false)}>{t.work.confirmNo}</Button>
            <Button busy={busy} disabled={busy} onClick={() => void send()}>{busy ? t.work.sending : t.work.confirmYes}</Button>
          </>
        )}>
        <p>{work.moderated ? m.confirmBody : t.work.confirmBody}</p>
      </StudentConfirmation>
      <StudentConfirmation open={discarding} title={t.work.discardTitle} onClose={() => setDiscarding(false)}
        actions={(
          <>
            <Button tone="quiet" onClick={() => { dropDraft(kept); setDraft(original.current); setFields({}); setDiscarding(false); }}>{t.work.discard}</Button>
            <Button onClick={() => setDiscarding(false)}>{t.work.keep}</Button>
          </>
        )}>
        <p>{t.work.discardBody}</p>
      </StudentConfirmation>
    </>,
  );
}
