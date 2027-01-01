"use client";

// EF-14: the student's reflection beside the submission that stands now. Optional, written after the submission is
// confirmed, so nothing here can hold a submission back; once sent it is not changed.
import { Button, Checkbox, TextArea, codePointCount, counterText, type UiLocale } from "@ductura/ui";
import { useRef, useState, type FormEvent } from "react";

import { signInHref } from "../../../../../../../src/client/api";
import { copyStorage } from "../../../editor/save-status/recovery";
import { shellScope } from "../../../shell-session";
import type { ApiCall } from "../../../shared/api-call";
import { useRequestKey } from "../../../shared/actions/request-key";
import { threadLine, type Reflection, type Threads } from "../../../shared/submission-reflections/reflections";
import styles from "../../../shared/submission-reflections/reflections.module.css";
import { reflectionWords, type ReflectionWords } from "../../../shared/submission-reflections/words";
import { keepUnsent } from "../../../shared/unsent/unsent-text";

export type ReflectionCall = ApiCall<"student.submission-reflection.post">;
const TEXT_MAX = 2000;
const THREADS_MAX = 50;
const here = () => window.location.pathname + window.location.search;

export type ReflectionFormProps = {
  readonly assignmentId: string;
  readonly submission: { readonly submissionId: string; readonly attempt: number; readonly revision: number };
  readonly threads: Threads;
  readonly locale: UiLocale;
  readonly call: () => ReflectionCall;
  /** The form was opened: the comments are needed. */
  readonly onOpen: () => void;
  /** The server's own record; only it is shown as sent. */
  readonly onSent: (reflection: Reflection) => void;
  /** Somebody of the team was first. */
  readonly onExists: () => void;
  /** A chosen comment is gone: read the comments again. */
  readonly onThreadsChanged: () => void;
  /** A reflection of this submission is on screen; the form stays only to give back a text that was not sent. */
  readonly taken: boolean;
};

export default function ReflectionForm({ assignmentId, submission, threads, locale, call, onOpen, onSent, onExists, onThreadsChanged, taken }: ReflectionFormProps) {
  const t = reflectionWords[locale];
  const { submissionId, attempt, revision } = submission;
  const field = useRef<HTMLTextAreaElement>(null);
  const kept = useRef<string | null>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const [error, setError] = useState<"empty" | "long" | null>(null);
  const [note, setNote] = useState<keyof ReflectionWords | null>(null);
  const [sending, setSending] = useState(false);
  const label = t.label.replace("{n}", String(attempt));
  const offered = Array.isArray(threads) ? threads.filter((thread) => thread.comments[0]?.role === "teacher") : [];
  const threadIds = Array.isArray(threads) ? offered.filter((thread) => chosen.includes(thread.id)).map((thread) => thread.id) : [];
  const body = { submissionId, text: text.trim().normalize("NFC"), threadIds };
  const send = useRequestKey("student.submission-reflection.post", body);

  const show = () => { if (!open) { setOpen(true); onOpen(); } };

  /** Once for the same text, so pressing again after the session ended does not leave two copies. */
  function keep(): boolean {
    if (kept.current === text) return true;
    const scope = shellScope();
    const copy = { path: here(), title: t.title, at: Date.now(), fields: [{ label, text, fill: true }] };
    if (scope === null || !keepUnsent(copyStorage(), scope, copy)) return false;
    kept.current = text;
    return true;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending || taken) return;
    const problem = body.text === "" ? "empty" : codePointCount(body.text) > TEXT_MAX ? "long" : null;
    setError(problem);
    setNote(null);
    if (problem !== null) return field.current?.focus();
    setSending(true);
    const outcome = await send(
      (requestKey) => call()("student.submission-reflection.post", { params: { assignmentId }, query: undefined, body: { ...body, requestKey } }),
      { expected: ({ status, body: made }) => status === 201 && made?.attempt === attempt && made.revision === revision && Array.isArray(made.threadIds) },
    );
    setSending(false);
    if (outcome.kind === "done") return onSent(outcome.result.body);
    if (outcome.kind === "unconfirmed") return setNote("unconfirmed");
    if (outcome.status === 401) return setNote(keep() ? "expiredKept" : "expiredLost");
    if (outcome.status === 409) { setNote("exists"); return onExists(); }
    if (outcome.status === 422 && threadIds.length > 0) onThreadsChanged();
    // An earlier attempt may have been saved, so "not sent" would be a guess.
    if (outcome.unconfirmed) return setNote("unconfirmed");
    setNote(outcome.status === 404 ? "missing" : outcome.status === 422 && threadIds.length > 0 ? "changed" : "refused");
  }

  if (taken && (note !== "exists" || text === "")) return null;
  const expired = note === "expiredKept" || note === "expiredLost";
  return (
    <details className={styles.form} open={open} data-testid="reflection-form"
      onToggle={(event) => { if (event.currentTarget.open) show(); else setOpen(false); }}>
      <summary>{t.write}</summary>
      <form noValidate onSubmit={(event) => void submit(event)}>
        {!taken && <p>{t.lead}</p>}
        <TextArea ref={field} label={label} rows={5} value={text} busy={sending} readOnly={taken}
          error={error === null ? undefined : t[error]} hint={counterText(t.count, codePointCount(text.trim()), TEXT_MAX)}
          onChange={(event) => { setText(event.currentTarget.value); setError(null); show(); }} />
        {!taken && (threads === null ? <p role="status">{t.commentsLoading}</p>
          : threads === "unread" ? <p>{t.commentsUnread}</p>
            : offered.length > 0 && (
              <fieldset disabled={sending}>
                <legend>{t.comments}</legend>
                {offered.length > THREADS_MAX && <p>{t.commentsMost}</p>}
                {offered.map((thread) => {
                  const on = threadIds.includes(thread.id);
                  return <Checkbox key={thread.id} label={threadLine(thread, t.comment)} checked={on} disabled={!on && threadIds.length >= THREADS_MAX}
                    onChange={() => setChosen((ids) => on ? ids.filter((id) => id !== thread.id) : [...ids, thread.id])} />;
                })}
              </fieldset>
            ))}
        {note !== null && <p role="alert">{t[note]}{expired && <> <a href={signInHref(here())}>{t.signIn}</a></>}</p>}
        {!taken && <Button type="submit" busy={sending}>{sending ? t.sending : t.send}</Button>}
      </form>
    </details>
  );
}
