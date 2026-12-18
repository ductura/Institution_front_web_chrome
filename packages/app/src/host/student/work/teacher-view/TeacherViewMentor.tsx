"use client";

import { useEffect, useRef, useState } from "react";

import type { PlacedThread } from "../../../../../../../src/components/teacher/TeacherComments.tsx";
import type { ListOutcome } from "../../../../../../../src/client/comments.ts";
import { formatDateTimeHr } from "../../../../../../../src/lib/i18n/hr.ts";
import { messagesHr } from "../../../../../../../src/lib/i18n/messages.hr.ts";

import { COMMENT_STEP_EVENT, stepOf, takeCommentStep } from "../../../editor/comments/comment-step";
import { commentsHr } from "../../../editor/comments/messages.hr";
import { MentorTab } from "../../../editor/right/MentorTab";
import { ThreadCard, type ThreadKind } from "../../../editor/right/thread/ThreadCard";
import styles from "./mentor.module.css";

const t = messagesHr.comments;

const KIND: Record<string, ThreadKind> = { must: "must", sugg: "sugg", q: "question", praise: "praise" };

export type TeacherViewComments = {
  readonly outcome: ListOutcome | null;
  readonly placed: readonly PlacedThread[];
  /** Brings the place of a comment into view in the text. */
  readonly show: (range: NonNullable<PlacedThread["range"]>) => void;
};

/**
 * "Kako vidi nastavnik": the same Mentor panel the student knows (MentorTab and the shared ThreadCard), read the way the
 * teacher sees it. Nothing here writes: the cards show the quote, the words, the replies and the place; the quote is
 * "Pokaži u tekstu". The head, the filters, the foot and the empty state are MentorTab's own.
 */
export function TeacherViewMentor({ outcome, placed, show }: TeacherViewComments) {
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string | null>(null);

  // The foot's arrows step through the cards the filter shows (the same request the student's panel answers).
  useEffect(() => {
    const step = (by: 1 | -1) => {
      const cards = Array.from(root.current?.querySelectorAll<HTMLElement>("[data-cid]") ?? []).filter((card) => card.offsetParent !== null);
      if (cards.length === 0) return;
      const at = cards.findIndex((card) => card.dataset.cid === active);
      const next = cards[(at < 0 ? (by === 1 ? 0 : cards.length - 1) : (at + by + cards.length) % cards.length)];
      if (!next) return;
      setActive(next.dataset.cid ?? null);
      next.scrollIntoView({ block: "nearest" });
    };
    const onStep = (event: Event) => {
      if (stepOf(event) === null) return;
      const by = takeCommentStep();
      if (by !== null) step(by);
    };
    document.addEventListener(COMMENT_STEP_EVENT, onStep);
    return () => document.removeEventListener(COMMENT_STEP_EVENT, onStep);
  }, [active]);

  let list;
  if (outcome === null) list = <p className="rail-empty" role="status">{t.loading}</p>;
  else if (outcome.kind === "forbidden") list = <p className="rail-empty">{t.notAvailable}</p>;
  else if (outcome.kind !== "ok") list = <p className="rail-empty" role="status">{t[outcome.kind]}</p>;
  else if (placed.length === 0) list = <p className="rail-empty">{commentsHr.empty}</p>;
  else list = <ul className={styles.list}>{placed.map(({ thread, range, pending }) => {
    const [first, ...replies] = thread.comments;
    const resolved = thread.state === "resolved";
    return (
      <ThreadCard key={thread.id} id={thread.id} kind={thread.kind ? (KIND[thread.kind] ?? null) : null}
        label={thread.kind ? commentsHr.kinds[thread.kind] : t.state[thread.state]} tone={thread.kind === "must" ? "warn" : "neutral"}
        state={t.state[thread.state]} number={thread.number} active={thread.id === active} resolved={resolved} moreLabel={commentsHr.cardMore}
        quote={thread.anchor ? `„${thread.anchor.quote}”` : null} quoteTitle={thread.anchor?.quote}
        onShowQuote={range ? () => { setActive(thread.id); show(range); } : undefined}>
        {range || pending ? null : <p className={styles.note}>{t.notPlaced}</p>}
        {first ? <p className={styles.body}>{first.body}</p> : null}
        {first ? <p className={styles.date}>{formatDateTimeHr(first.createdWindow)}</p> : null}
        {replies.map((reply) => (
          <p key={reply.id} className={styles.reply}>
            <small>{reply.isOwn ? t.own : reply.role === "teacher" ? t.teacher : t.student}</small> {reply.body}
          </p>
        ))}
      </ThreadCard>
    );
  })}</ul>;

  // `data-panel-scroll` is what the Mentor panel's rules are scoped to; the padding is the student panel's own (14 px).
  return <div ref={root} className={styles.panel} data-panel-scroll=""><MentorTab canAsk={false}>{list}</MentorTab></div>;
}
