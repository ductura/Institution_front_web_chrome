"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Button, Select, TextArea } from "@ductura/ui";
import { StudentConfirmation } from "../StudentConfirmation";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import look from "../look/look.module.css";
import sheet from "../sheet/sheet.module.css";
import { Marks, Denied, Lines, notAnswer, PeerFrame } from "./Frame";
import { peerReviewText as t } from "./messages.hr";
import styles from "./Peer.module.css";
import { buildReview, EMPTY_DRAFT, grouped, MAX_TEXT, type Draft, type TextError } from "./model";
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
type Props = { assignmentId: string; taskId: string; call?: () => Api };

export default function ReviewPage(props: Props) {
  return <ReviewWork key={props.taskId} {...props} />;
}

function ReviewWork({ assignmentId, taskId, call = defaultCall }: Props) {
  const { base } = useHost();
  const here = appHref(base, `/student/zadatak/${encodeURIComponent(assignmentId)}/recenzija-radova/rad/${encodeURIComponent(taskId)}`);
  const list = appHref(base, `/student/zadatak/${encodeURIComponent(assignmentId)}/recenzija-radova`);
  const [read, setRead] = useState<Read<WorkView> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [fields, setFields] = useState<Readonly<Record<string, TextError>>>({});
  const [note, setNote] = useState<{ tone: "status" | "alert"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [sent, setSent] = useState(false);
  const [stale, setStale] = useState(false);

  useEffect(() => {
    let live = true;
    void readWork(call(), taskId).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") goToSignIn(here);
      if (result.kind === "ok" && result.view.moderated && result.view.moderation === "returned") {
        setDraft({
          byRubric: Object.fromEntries((result.view.byRubric ?? []).map(r => [r.key, r.text])),
          general: result.view.general ?? "",
        });
      }
      setRead(result);
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, taskId]);
  const retry = useCallback(() => { setRead(null); setAttempt((n) => n + 1); }, []);

  if (read?.kind === "denied") return <Denied />;
  const frame = (children: ReactNode) => (
    <PeerFrame title={t.work.title} lede={t.work.lead} back={{ href: list, label: t.backToList }}>{children}</PeerFrame>
  );
  const pending = notAnswer(read, retry);
  if (pending !== null || read === null || read.kind !== "ok") return frame(pending);
  const work = read.view;
  const m = t.moderation;
  const returned = work.moderated && work.moderation === "returned";
  const waiting = work.moderated && (work.moderation === "awaiting" || work.moderation === "approved");
  const paragraphs = work.moderated ? work.document.blocks.filter(b => b.kind === "paragraph").map((_, i) => {
    const label = m.paragraph.replace("{n}", String(i + 1));
    return { value: label, label };
  }) : [];
  // The number is visible and editable in the general comment. No excerpt or author data is copied.
  const current = paragraphs.find(p => draft.general.startsWith(p.value + "\n") || draft.general.startsWith(p.value + "\r\n"))?.value;
  function selectPassage(value: string) {
    const rest = current ? draft.general.slice(current.length).replace(/^\r?\n/, "") : draft.general;
    setDraft({ ...draft, general: value ? value + "\n" + rest : rest });
  }
  let paragraph = 0;

  function ask() {
    if (busy || stale || waiting) return;
    setNote(null);
    const built = buildReview(work.rubrics, draft);
    if (!built.ok) {
      setFields(built.fields);
      setNote({ tone: "alert", text: built.error === "empty" ? (work.moderated ? m.required : t.errors.empty) : t.errors.invalid });
      return;
    }
    if (work.moderated && built.body.byRubric.length !== work.rubrics.length) {
      setNote({ tone: "alert", text: m.required });
      return;
    }
    setFields({});
    setConfirming(true);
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
    if (outcome.kind === "done") { setSent(true); setNote({ tone: "status", text: work.moderated ? m.submitted : t.work.sent }); return; }
    if (outcome.kind === "conflict") setStale(true);
    setNote({ tone: "alert", text: FAILURE[outcome.kind] });
  }

  const errorOf = (key: string): string | undefined => {
    const e = fields[key];
    return e === undefined ? undefined : t.errors[e];
  };

  return frame(
    <>
      {note !== null && (note.tone === "alert" ? <p role="alert" className={sheet.error}>{note.text}</p> : <p role="status">{note.text}</p>)}
      {waiting && <p role="status">{work.moderation === "awaiting" ? m.submitted : m.approved}</p>}
      {returned && !work.reviewId && <p role="alert" className={sheet.error}>{m.conflict}</p>}
      <div className={styles.review}>
        <article className={sheet.sheet} aria-labelledby="recenzija-rad" data-submitted-text="">
          <h2 id="recenzija-rad" className={look.sr}>{t.work.textTitle}</h2>
          <div className={styles.work} data-testid="anonymous-work">
            {work.document.blocks.length === 0 && <p>{t.work.emptyDocument}</p>}
            {grouped(work.document.blocks).map((item, i) => {
              if (item.kind === "list") return <ul key={i}>{item.items.map((text, j) => <li key={j}>{text}</li>)}</ul>;
              const { kind, text } = item.block;
              if (kind === "heading") return <h3 key={i}>{text}</h3>;
              if (kind === "quote") return <blockquote key={i}><p>{text}</p></blockquote>;
              if (work.moderated) {
                const number = ++paragraph;
                return <p key={i} className={styles.passage} data-current={paragraphs[number - 1]?.value === current || undefined}>
                  <span>{number}</span><span>{text}</span>
                </p>;
              }
              return <p key={i}>{text}</p>;
            })}
          </div>
        </article>
        <div className={styles.beside}>
          {sent || waiting || (returned && !work.reviewId) ? (
            <p><a className={`${look.btn} ${look.main}`} href={list} data-testid="back-to-list">{t.backToList}</a></p>
          ) : (
            <section className={styles.form} aria-labelledby="recenzija-obrazac">
              <h2 id="recenzija-obrazac" className={sheet.head}>{work.moderated ? returned ? m.revise : m.title : t.work.formTitle}</h2>
              {returned && work.reason && <aside className={styles.told}>
                <h3>{m.reason}</h3>
                <Lines text={work.reason} />
                <p className={sheet.fine}>{m.reasonNote}</p>
              </aside>}
              <form noValidate onSubmit={(event) => { event.preventDefault(); ask(); }}>
                {paragraphs.length > 0 && <Select label={m.passage} placeholder={m.whole} hint={m.passageHint}
                  value={current ?? ""} options={paragraphs} onChange={(e) => selectPassage(e.target.value)} disabled={busy} />}
                {work.rubrics.map((rubric) => (
                  <TextArea key={rubric.key} label={rubric.label} hint={work.moderated ? m.hint : t.work.rubricHint} busy={busy} maxLength={MAX_TEXT * 2} value={draft.byRubric[rubric.key] ?? ""}
                    error={errorOf(rubric.key)} onChange={(e) => setDraft({ ...draft, byRubric: { ...draft.byRubric, [rubric.key]: e.target.value } })} />
                ))}
                <TextArea label={t.work.general} hint={t.work.generalHint} busy={busy} maxLength={MAX_TEXT * 2} value={draft.general}
                  error={errorOf("general")} onChange={(e) => setDraft({ ...draft, general: e.target.value })} />
                <button type="submit" className={`${look.btn} ${look.main} ${styles.submitReview}`} aria-busy={busy || undefined} disabled={busy || stale}>{busy ? t.work.sending : work.moderated ? m.submit : t.work.send}</button>
              </form>
              <StudentConfirmation open={confirming} title={work.moderated ? m.confirm : t.work.confirmTitle} onClose={() => { if (!busy) setConfirming(false); }} dismissible={!busy}
                actions={(
                  <>
                    <Button tone="quiet" disabled={busy} onClick={() => setConfirming(false)}>{t.work.confirmNo}</Button>
                    <Button busy={busy} disabled={busy} onClick={() => void send()}>{busy ? t.work.sending : t.work.confirmYes}</Button>
                  </>
                )}>
                <p>{work.moderated ? m.confirmBody : t.work.confirmBody}</p>
              </StudentConfirmation>
            </section>
          )}
          <Marks />
          {work.moderated && <p className={sheet.fine}>{m.info}</p>}
        </div>
      </div>
    </>,
  );
}
