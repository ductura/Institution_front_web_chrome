"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { RouteLoading } from "@ductura/ui";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { ListSkeleton } from "../../states/ListSkeleton";
import { LoadAlert } from "../../states/States";
import { useUnsentSource } from "../../shared/unsent/unsent-source";
import { ICONS, LookPage } from "../look/Look";
import look from "../look/look.module.css";
import styles from "./QuestionnairePage.module.css";
import { questionnaireText as t } from "./messages.hr";
import { answered, buildSheet, emptyField, MAX_TEXT, scaleValues, shownAnswer, type Fields, type Value } from "./model";
import { readForm, readList, readPublished, sendSheet, type Form, type FormRead, type ListRead, type Published, type PublishedRead, type Row } from "./read";
import { day, ResultsView } from "./Results";

type Api = ReturnType<typeof createApi>;
const defaultCall = (): Api => createApi();
type Note = { tone: "status" | "alert"; text: string };

/**
 * Student: "Upitnici" (WEB-V18-UPITNIK-ISPUNJAVANJE). The open questionnaires of the student's courses, the form of
 * one, and one sheet of answers. The notice that answers are not linked to the student's name stands with the
 * questionnaire before and while it is filled in, in full. A row only picks a questionnaire. A note of success follows only the server's answer; loading, error and empty are three different states.
 * Published results (totals only) are a list of their own below the open ones and fail on their own.
 * `call` is for tests.
 */
export default function QuestionnairePage({ call = defaultCall }: { call?: () => Api }) {
  const { base } = useHost();
  const here = appHref(base, "/student/upitnici");
  const [list, setList] = useState<ListRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  // Counts the picks, so the focus goes to the cover on each one: on a narrow screen it stands below the lists.
  const [picked, setPicked] = useState(0);
  const cover = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (picked > 0) cover.current?.focus(); }, [picked]);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let live = true;
    void readList(call()).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") goToSignIn(here);
      setList(result);
    });
    return () => { live = false; };
    // `call` and `here` are stable per visit; the attempt is what asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const [published, setPublished] = useState<PublishedRead | null>(null);
  const [again, setAgain] = useState(0);
  const [shown, setShown] = useState<Published | null>(null);
  useEffect(() => {
    let live = true;
    void readPublished(call()).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") goToSignIn(here);
      setPublished(result);
    });
    return () => { live = false; };
    // As above: the attempt is what asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [again]);

  // Focus only rows from the signed-in student's current list. Leave any open answers intact.
  const [target, setTarget] = useState<string | null>(null);
  const loaded = list?.kind === "ok";
  useEffect(() => {
    if (!loaded) return;
    const reveal = () => {
      const match = /^#upitnik-([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i.exec(window.location.hash);
      const row = match ? document.getElementById("upitnik-" + match[1]!.toLowerCase()) : null;
      setTarget(match?.[1]?.toLowerCase() ?? null);
      row?.focus({ preventScroll: true });
      row?.scrollIntoView?.({ block: "center" });
    };
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [loaded]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  async function reconcile(): Promise<ListRead> {
    const result = await readList(call());
    if (result.kind === "signedOut") goToSignIn(here);
    // A failed re-read must not replace the list: that would drop the form and the answers typed into it.
    if (result.kind === "ok") setList(result);
    return result;
  }
  // What came of the sheet is said at the top; the focus goes there, as the form it was in is gone.
  const told = useRef<HTMLDivElement>(null);
  useEffect(() => { if (note !== null) told.current?.focus(); }, [note]);

  const frame = (children: ReactNode) => (
    <LookPage title={t.title} back={{ href: appHref(base, "/student/moji-zadaci"), label: t.back, inBar: true }}>{children}</LookPage>
  );

  if (list === null || list.kind === "signedOut") return frame(<div className={look.state}><ListSkeleton label={t.loading} /></div>);
  if (list.kind === "unavailable") return frame(<div className={look.state}><LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: reload }} /></div>);
  const rows = list.questionnaires;
  const next = rows.find((row) => !row.participated);
  const opened = rows.find((row) => row.id === openId && !row.participated);
  const still = (match: (row: Row) => boolean) => rows.find((row) => !row.participated && match(row));
  const chosen = still((row) => row.id === selected) ?? still((row) => row.id.toLowerCase() === target) ?? next;
  const current = shown === null ? opened ?? chosen : undefined;
  const select = (row: Row) => {
    // The open form keeps what was typed into it.
    if (opened?.id === row.id) return;
    setNote(null); setShown(null); setOpenId(null); setSelected(row.id); setPicked((n) => n + 1);
  };
  const open = (row: Row) => { setNote(null); setShown(null); setSelected(row.id); setOpenId(row.id); };
  const show = (row: Published) => { setNote(null); setOpenId(null); setShown(row); };
  const results = published?.kind === "ok" ? published.questionnaires : [];
  const nothing = rows.length === 0 && published?.kind === "ok" && results.length === 0;
  return frame(
    <>
      {target && !rows.some(row => row.id.toLowerCase() === target) && note === null && <p role="status" className={look.told}>{t.noLongerOpen}</p>}
      {note !== null && <div ref={told} tabIndex={-1} className={styles.note}>{note.tone === "alert" ? <LoadAlert body={note.text} /> : <p role="status">{note.text}</p>}</div>}
      {nothing ? (
        <div className={look.state}><p><strong>{t.noQuestionnaires.title}</strong></p><p className={look.quiet}>{t.noQuestionnaires.body}</p></div>
      ) : (
        <div className={look.desk}>
          <section className={look.items} aria-label={t.listTitle}>
            <h2>{t.listTitle}</h2>
            {rows.length === 0 ? <p className={look.none}>{t.noQuestionnaires.title}</p> : null}
            <ul>
              {rows.map((row) => {
                const from = target === row.id.toLowerCase();
                const words = <span><strong>{row.title}</strong>{from ? <span className={look.quiet}>{t.fromNotification}</span> : null}</span>;
                return (
                  <li key={row.id} id={`upitnik-${row.id.toLowerCase()}`} tabIndex={-1} className={styles.item} data-from-notification={from || undefined} data-testid="questionnaire">
                    {row.participated
                      ? <div className={`${look.row} ${styles.row}`} title={t.filledHint}>{words}<span className={`${look.end} ${styles.does}`}>{ICONS.tick}{t.filled}</span></div>
                      : (
                        <button type="button" className={`${look.row} ${styles.row}`} disabled={sending} aria-expanded={current?.id === row.id} onClick={() => select(row)}>
                          {words}<span className={`${styles.does} ${styles.pick}`}>{ICONS.arrow}</span>
                        </button>
                      )}
                  </li>
                );
              })}
            </ul>
            <h2 className={styles.published}>{t.results.title}</h2>
            {published === null || published.kind === "signedOut" ? <ListSkeleton label={t.results.loading} />
              : published.kind === "unavailable" ? <LoadAlert body={t.results.unavailable} retry={{ label: t.retry, onRetry: () => { setPublished(null); setAgain((n) => n + 1); } }} />
                : results.length === 0 ? <p className={look.none}>{t.results.none}</p>
                  : (
                    <ul>
                      {results.map((row) => (
                        <li key={row.id} className={styles.item} data-testid="published">
                          <button type="button" className={`${look.row} ${styles.row}`} disabled={sending} aria-expanded={shown?.id === row.id} onClick={() => show(row)}>
                            <span><strong>{row.title}</strong><span className={look.quiet}>{t.results.published.replace("{date}", day(row.publishedOn))}</span></span>
                            <span className={styles.does}><span className={styles.word}>{t.results.open}</span>{ICONS.arrow}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
          </section>
          <section className={look.panel}>
            {shown !== null ? (
              <ResultsView
                key={shown.id} id={shown.id} title={shown.title} call={call} here={here}
                onClose={() => setShown(null)}
                onGone={() => { setShown(null); setNote({ tone: "alert", text: t.results.gone }); setAgain((n) => n + 1); }}
              />
            ) : opened !== undefined ? (
              <FormCard
                key={opened.id} id={opened.id} title={opened.title} call={call} here={here}
                onClose={() => setOpenId(null)} onBusy={setSending}
                onFinished={async (outcome) => {
                  setOpenId(null);
                  setNote(outcome === "saved" ? { tone: "status", text: t.saved } : outcome === "conflict" ? { tone: "alert", text: t.conflict }
                    : outcome === "gone" ? { tone: "alert", text: t.gone } : { tone: "alert", text: t.unknown });
                  await reconcile();
                }}
                onUnknown={async () => {
                  // The sheet may have been kept: read again; the form stays open only while the server shows no sheet.
                  const result = await reconcile();
                  const kept = result.kind === "ok" && result.questionnaires.some((r: Row) => r.id === openId && r.participated);
                  if (kept) { setOpenId(null); setNote({ tone: "status", text: t.saved }); }
                  return kept;
                }}
              />
            ) : rows.length === 0 ? null : (
              <div className={styles.cover}>
                <p ref={cover} tabIndex={-1} className={styles.title}>{chosen?.title ?? t.allFilled}</p>
                {chosen === undefined ? <p>{t.filledHint}</p> : (
                  <>
                    <p>{t.optionalNote}</p>
                    <Notice />
                    <button type="button" className={`${look.btn} ${look.main}`} disabled={sending} aria-label={t.fillAria.replace("{title}", chosen.title)} onClick={() => open(chosen)}>{t.fill}{ICONS.arrow}</button>
                  </>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </>,
  );
}

/** What happens to the answers, said beside the questionnaire before anything is filled in. */
const Notice = () => <p role="note" className={styles.hint}>{t.anonymityNotice}</p>;

type Finish = "saved" | "conflict" | "gone";

function FormCard({ id, title, call, here, onClose, onBusy, onFinished, onUnknown }: {
  id: string; title: string; call: () => Api; here: string; onClose: () => void; onBusy: (busy: boolean) => void;
  onFinished: (outcome: Finish) => Promise<void>; onUnknown: () => Promise<boolean>;
}) {
  const [read, setRead] = useState<FormRead | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    void readForm(call(), id).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") goToSignIn(here);
      if (result.kind === "notFound") { void onFinished("gone"); return; }
      setRead(result);
    });
    return () => { live = false; };
    // `call`, `here` and `onFinished` are stable per visit; the attempt and the id are what ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, id]);

  const page = (children: ReactNode) => (
    <div className={styles.cover}>
      <h2 className={styles.title} aria-label={t.formTitle.replace("{title}", title)}>{title}</h2>
      <Notice />
      {children}
    </div>
  );
  if (read === null || read.kind === "signedOut" || read.kind === "notFound") return page(<RouteLoading label={t.loadingForm} />);
  if (read.kind === "unavailable") {
    return page(<><LoadAlert body={t.formUnavailable} retry={{ label: t.retry, onRetry: () => setAttempt((n) => n + 1) }} /><button type="button" className={look.link} onClick={onClose}>{t.close}</button></>);
  }
  if (read.form.participated) return page(<><p role="status">{t.filledHint}</p><button type="button" className={look.link} onClick={onClose}>{t.close}</button></>);
  return <Sheet form={read.form} title={title} call={call} here={here} onClose={onClose} onBusy={onBusy} onFinished={onFinished} onUnknown={onUnknown} />;
}

type Question = Form["questions"][number];

/** One question: circles for one answer, squares for several, a ruler for a scale, lines to write on. */
function Field({ q, value, error, busy, onChange }: { q: Question; value: string | readonly string[]; error: string | undefined; busy: boolean; onChange: (value: string | readonly string[]) => void }) {
  const id = useId();
  const hint = q.kind === "scale" ? (q.scale === null ? "" : t.hintScale.replace("{min}", String(q.scale.min)).replace("{max}", String(q.scale.max)))
    : q.kind === "single" ? t.hintSingle : q.kind === "multiple" ? t.hintMultiple : q.kind === "number" ? t.hintNumber : t.textHint.replace("{max}", String(MAX_TEXT));
  const question = <><b aria-hidden="true">{q.order}.</b><span className={look.sr}>{q.order}. </span>{q.text}</>;
  const notes = (
    <>
      <p id={`${id}-hint`} className={styles.hint}>{hint}</p>
      {error === undefined ? null : <p id={`${id}-error`} role="alert" className={styles.error}>{error}</p>}
    </>
  );
  const described = error === undefined ? `${id}-hint` : `${id}-error ${id}-hint`;
  if (q.kind === "text" || q.kind === "number") {
    const field = { id, className: styles.answer, value: value as string, readOnly: busy, "aria-busy": busy || undefined, "aria-invalid": error === undefined ? undefined : true, "aria-describedby": described };
    return (
      <div className={styles.question} data-testid="question">
        <label htmlFor={id} className={styles.ask}>{question}</label>
        {q.kind === "text" ? <textarea {...field} rows={3} onChange={(e) => onChange(e.target.value)} /> : <input {...field} inputMode="decimal" autoComplete="off" onChange={(e) => onChange(e.target.value)} />}
        {notes}
      </div>
    );
  }
  const several = q.kind === "multiple";
  const options = q.kind === "scale" ? scaleValues(q).map((n) => ({ code: String(n), label: String(n) })) : q.options ?? [];
  const on = (code: string) => (several ? value.includes(code) : value === code);
  return (
    <fieldset className={styles.question} data-testid="question" disabled={busy} aria-describedby={described}>
      <legend className={styles.ask}>{question}</legend>
      <div className={q.kind === "scale" ? styles.scale : styles.options}>
        {options.map(({ code, label }) => (
          <label key={code}>
            <input type={several ? "checkbox" : "radio"} name={`q-${q.id}`} value={code} checked={on(code)}
              onChange={(e) => {
                if (!several) return onChange(code);
                const now = Array.isArray(value) ? value : [];
                onChange(e.target.checked ? [...now, code] : now.filter((c) => c !== code));
              }} />
            <span>{label}</span>
          </label>
        ))}
      </div>
      {notes}
    </fieldset>
  );
}

function Sheet({ form, title, call, here, onClose, onBusy, onFinished, onUnknown }: {
  form: Form; title: string; call: () => Api; here: string; onClose: () => void; onBusy: (busy: boolean) => void;
  onFinished: (outcome: Finish) => Promise<void>; onUnknown: () => Promise<boolean>;
}) {
  const [fields, setFields] = useState<Fields>(() => Object.fromEntries(form.questions.map((q) => [q.id, emptyField(q)])));
  // The answers stay while they are looked over; another questionnaire may be open when the page comes back.
  useUnsentSource((text) => (Object.values(fields).includes(text) ? { fill: false, about: title } : null));
  const [error, setError] = useState<{ questionId: string | null; text: string } | null>(null);
  const [busy, setBusyState] = useState(false);
  // The page also locks its list while a sheet is on the way, so the finished request cannot close another form.
  const setBusy = (value: boolean) => { setBusyState(value); onBusy(value); };
  const questions = [...form.questions].sort((a, b) => a.order - b.order);
  const set = (qid: string, value: string | readonly string[]) => setFields((f) => ({ ...f, [qid]: value }));
  // The answers as they would be sent, shown for one more look; null while the student is still filling in.
  const [review, setReview] = useState<ReadonlyMap<string, Value> | null>(null);
  const errorOf = (qid: string) => (error?.questionId === qid ? error.text : undefined);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const built = buildSheet(form.questions, fields);
    if (!built.ok) {
      const text = built.error === "textTooLong" ? t.errors.textTooLong.replace("{max}", String(MAX_TEXT)) : t.errors[built.error];
      setError({ questionId: built.error === "none" ? null : built.questionId, text });
      return;
    }
    setError(null);
    if (review === null) { setReview(new Map(built.answers.map((a) => [a.questionId, a.value]))); return; }
    setBusy(true);
    const outcome = await sendSheet(call(), form.id, { answers: built.answers });
    if (outcome.kind === "signedOut") { setBusy(false); goToSignIn(here); return; }
    if (outcome.kind === "saved") { await onFinished("saved"); setBusy(false); return; }
    if (outcome.kind === "conflict") { await onFinished("conflict"); setBusy(false); return; }
    if (outcome.kind === "notFound") { await onFinished("gone"); setBusy(false); return; }
    if (outcome.kind === "invalid") { setReview(null); setError({ questionId: null, text: t.invalid }); setBusy(false); return; }
    // Unknown: the page asks the server whether the sheet was kept before it lets the student send again.
    const kept = await onUnknown();
    if (!kept) { setError({ questionId: null, text: t.unknown }); setBusy(false); }
  }

  // The form opens where the cover stood, so the focus follows it.
  const head = useRef<HTMLHeadingElement>(null);
  const reviewing = review !== null;
  useEffect(() => { head.current?.focus(); }, [reviewing]);
  const total = questions.length;
  const done = questions.filter((q) => answered(fields[q.id])).length;
  const bar = useRef<HTMLElement>(null);
  useEffect(() => { bar.current?.style.setProperty("width", `${total === 0 ? 0 : (done / total) * 100}%`); }, [done, total, reviewing]);
  return (
    <form onSubmit={(event) => void send(event)} noValidate>
      <div>
        <h2 ref={head} tabIndex={-1} className={styles.title} aria-label={t.formTitle.replace("{title}", title)}>{title}</h2>
        <Notice />
        {review === null ? (
          <>
            <p className={styles.lead}>{t.optionalNote}</p>
            {questions.map((q) => (
              <Field key={q.id} q={q} value={fields[q.id] ?? emptyField(q)} error={errorOf(q.id)} busy={busy} onChange={(value) => set(q.id, value)} />
            ))}
          </>
        ) : (
          <>
            <h3 className={styles.ask}>{t.reviewTitle}</h3>
            <p className={styles.lead}>{t.reviewNote}</p>
            <dl className={styles.review}>
              {questions.map((q) => {
                const value = review.get(q.id);
                return (
                  <div key={q.id}>
                    <dt>{q.order}. {q.text}</dt>
                    <dd data-empty={value === undefined || undefined}>{value === undefined ? t.noAnswer : shownAnswer(q, value)}</dd>
                  </div>
                );
              })}
            </dl>
          </>
        )}
      </div>
      {error !== null && error.questionId === null && <div className={styles.note}><LoadAlert body={error.text} /></div>}
      <div className={look.act}>
        <div>
          <p>{t.answered.replace("{n}", String(done)).replace("{total}", String(total))}</p>
          <div className={look.bar} aria-hidden="true"><i ref={bar} /></div>
          {review === null ? null : <button type="button" className={`${look.link} ${styles.edit}`} disabled={busy} onClick={() => { setReview(null); setError(null); }}>{t.edit}</button>}
          <button type="button" className={look.link} disabled={busy} onClick={onClose}>{t.close}</button>
        </div>
        <button type="submit" className={`${look.btn} ${look.main}`} aria-disabled={busy || undefined} aria-busy={busy || undefined}>{busy ? t.submitting : review === null ? t.review : t.submit}</button>
      </div>
    </form>
  );
}
