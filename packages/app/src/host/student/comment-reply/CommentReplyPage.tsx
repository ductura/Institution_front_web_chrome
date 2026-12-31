"use client";

// IDE-T2: /student/radni-prostor/<assignmentId>/komentari, the mentor's open comments with a short answer to each,
// for a phone, without the editor. The work's document is found as on the other student pages (useWorkDocument);
// the list and the answer go through collaboration.comments.post (src/client/comments.ts).
import { notFound } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { Button, TextArea } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/index.ts";
import { assignmentIdOf } from "../../../../../../src/components/editor/EditorPage.read.ts";
import { goToSignIn, signInHref } from "../../../../../../src/client/api.ts";
import { listComments, replyComment, type CommentThread } from "../../../../../../src/client/comments.ts";
import { watchSessionEnd, type SessionWatch } from "../../../../../../src/client/session-end.ts";
import { browserMarkStore, currentSession } from "../../../../../../src/client/session-marks.ts";

import { hostText } from "../../../text";
import { useHost } from "../../context";
import { bodyText } from "../../editor/comments/model";
import { commentsHr } from "../../editor/comments/messages.hr";
import { copyStorage } from "../../editor/save-status/recovery";
import { shellScope } from "../../shell-session";
import { keepUnsent } from "../../shared/unsent/unsent-text";
import { ListSkeleton } from "../../states/ListSkeleton";
import { LookPage } from "../look/Look";
import look from "../look/look.module.css";
import { useWorkDocument } from "../other";
import { workPagePath, workPath } from "../other/work-pages";
import { commentReplyText as text } from "./messages.hr";
import styles from "./comment-reply.module.css";

type Listed =
  | { readonly kind: "ready"; readonly threads: readonly CommentThread[] }
  | { readonly kind: "forbidden" | "unavailable" };

function Comments({ documentId, onSignedOut }: { documentId: string; onSignedOut: () => void }) {
  const [listed, setListed] = useState<Listed | null>(null);
  const [drafts, setDrafts] = useState<Readonly<Record<string, string>>>({});
  const [notes, setNotes] = useState<Readonly<Record<string, string>>>({});
  const [sending, setSending] = useState<string | null>(null);
  const watch = useRef<SessionWatch | null>(null);
  const live = useRef(true);
  const unsent = useRef<Record<string, string>>({});
  const numbers = useRef<Record<string, number>>({});
  const [expired, setExpired] = useState(false);
  const here = typeof window === "undefined" ? "" : window.location.pathname + window.location.search;
  const setDraft = useCallback((threadId: string, value: string) => {
    unsent.current[threadId] = value;
    setDrafts((all) => ({ ...all, [threadId]: value }));
  }, []);
  // An expired session: the words are kept for this person's next sign-in before the page is left; if the browser
  // cannot keep them, the page stays, so they can be copied.
  const leave = useCallback(() => {
    const fields = Object.entries(unsent.current).filter(([, value]) => value.trim() !== "")
      .map(([id, value]) => ({ label: text.replyLabel(numbers.current[id] ?? 0), text: value, fill: true }));
    const scope = shellScope();
    const copy = { path: window.location.pathname + window.location.search, title: text.pageTitle, at: Date.now(), fields };
    if (fields.length === 0 || (scope !== null && keepUnsent(copyStorage(), scope, copy))) return onSignedOut();
    setExpired(true);
    setSending(null);
  }, [onSignedOut]);
  const current = useCallback(() => watch.current?.ended() !== true, []);

  const read = useCallback(async () => {
    const outcome = await listComments(documentId, current);
    if (!live.current) return;
    if (outcome.kind === "signedOut") return leave();
    if (outcome.kind === "ok") for (const thread of outcome.threads) numbers.current[thread.id] = thread.number;
    // A list that was read once stays on the screen if reading it again fails.
    setListed((shown) => outcome.kind === "ok" ? { kind: "ready", threads: outcome.threads }
      : outcome.kind === "forbidden" ? { kind: "forbidden" } : shown?.kind === "ready" ? shown : { kind: "unavailable" });
  }, [documentId, current, leave]);

  useEffect(() => {
    live.current = true;
    watch.current = watchSessionEnd(currentSession(browserMarkStore()), onSignedOut);
    void read();
    return () => { live.current = false; watch.current?.close(); };
  }, [read, onSignedOut]);

  async function send(threadId: string) {
    if (sending !== null) return;
    const note = (value: string) => setNotes((all) => ({ ...all, [threadId]: value }));
    const draft = drafts[threadId] ?? "";
    const body = bodyText(draft);
    if (body === null) return note(draft.trim() === "" ? commentsHr.replyEmpty : commentsHr.replyLong);
    setSending(threadId);
    note("");
    const outcome = await replyComment(threadId, body, current);
    if (!live.current) return;
    if (outcome === "signedOut") return leave();
    if (outcome === "ok") setDraft(threadId, "");
    note(outcome === "ok" ? text.sent : outcome === "forbidden" ? text.refused : outcome === "conflict" ? text.changed
      : outcome === "invalid" ? commentsHr.replyRetained : commentsHr.replyUnconfirmed);
    await read();
    if (live.current) setSending(null);
  }

  if (listed === null) return <div className={look.state}><ListSkeleton label={hostText.loading} /></div>;
  if (listed.kind !== "ready") return (
    <div className={look.state}>
      <p role="alert">{listed.kind === "forbidden" ? text.forbidden : text.unavailable}</p>
      {listed.kind === "unavailable" && <Button tone="secondary" onClick={() => { setListed(null); void read(); }}>{text.retry}</Button>}
    </div>
  );
  // A thread stays while there is something to say about an answer just sent to it, even if it was resolved meanwhile.
  const open = listed.threads.filter((thread) => thread.state !== "resolved" || notes[thread.id]);
  if (open.length === 0) return <p role="status" className={look.state}>{text.none}</p>;
  return (
    <>
    {expired && <p role="alert" className={look.state}>{text.expired} <a href={signInHref(here)}>{text.signIn}</a></p>}
    <ol className={styles.list}>
      {open.map((thread) => {
        const quote = thread.place?.quote ?? thread.anchor?.quote;
        return (
          <li key={thread.id} className={styles.thread}>
            <h2>{text.heading(thread.number)}</h2>
            {quote && <blockquote>{quote}</blockquote>}
            {thread.comments.map((comment) => (
              <p key={comment.id} className={styles.comment}>
                <b>{comment.role === "teacher" ? text.who.teacher : comment.isOwn ? text.who.student : text.otherStudent}</b>
                {comment.body ?? <i>{text.deleted}</i>}
              </p>
            ))}
            {thread.suggestion?.state === "pending" && <p className={styles.comment}><b>{text.suggests}</b>{thread.suggestion.text}</p>}
            {thread.state !== "resolved" && <>
              <TextArea label={text.replyLabel(thread.number)} rows={3} value={drafts[thread.id] ?? ""} readOnly={sending !== null}
                onChange={(event) => setDraft(thread.id, event.target.value)} />
              <Button disabled={sending !== null} aria-label={text.sendLabel(thread.number)} onClick={() => void send(thread.id)}>
                {sending === thread.id ? commentsHr.sending : commentsHr.send}
              </Button>
            </>}
            {notes[thread.id] && <p role="status" className={styles.note}>{notes[thread.id]}</p>}
          </li>
        );
      })}
    </ol>
    </>
  );
}

export default function CommentReplyPage({ assignmentId: raw }: { assignmentId: string }) {
  const { base } = useHost();
  const [attempt, setAttempt] = useState(0);
  const work = useWorkDocument(raw, "komentari", attempt);
  const id = assignmentIdOf(raw);
  const here = id === null ? "" : appHref(base, workPagePath(id, "komentari"));
  const signedOut = useCallback(() => goToSignIn(here), [here]);

  if (work?.kind === "notFound") notFound();
  const back = id === null ? undefined : { href: appHref(base, workPath(id)), label: text.openWork };

  let body: ReactNode;
  if (work === null) body = <div className={look.state}><ListSkeleton label={hostText.loading} /></div>;
  else if (work.kind === "invalid") body = <p role="status" className={look.state}>{text.invalid}</p>;
  else if (work.kind === "notStarted") body = <p role="status" className={look.state}>{text.notStarted}</p>;
  else if (work.kind === "denied") body = <p role="status" className={look.state}>{text.forbidden}</p>;
  else if (work.kind === "unavailable") body = (
    <div className={look.state}>
      <p role="alert">{text.unavailable}</p>
      <Button tone="secondary" onClick={() => setAttempt((n) => n + 1)}>{text.retry}</Button>
    </div>
  );
  // A presentation or a sheet has no document found this way; its comments are read in the work itself.
  else if (work.kind !== "document") body = <p role="status" className={look.state}>{text.elsewhere}</p>;
  else body = <Comments key={work.documentId} documentId={work.documentId} onSignedOut={signedOut} />;
  return <LookPage title={text.pageTitle} back={back} width="narrow">{body}</LookPage>;
}
