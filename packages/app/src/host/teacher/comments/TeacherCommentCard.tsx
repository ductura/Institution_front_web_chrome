import type { ReactNode } from "react";

import type { CommentKind } from "@/client/comments";

import { IconBookmark, IconCircleCheck, IconComment } from "../n06/mentor-icons";
import { teacherCommentsMessages as t } from "./messages.hr";
import styles from "./TeacherCommentCard.module.css";

/**
 * NAST-1: the teacher's comment card in the look of the student package's mentor mode: number, kind in colour, the chapter in grey,
 * a bookmark on the right, the quoted passage in italic serif (a click on it shows the passage in the text), the comment, a thin
 * rule and the actions on one row. The reply field opens only after "Odgovori". The data and the actions are the caller's.
 */
export default function TeacherCommentCard({
  label, number, kind, chapter = null, selected, resolved, quote, onQuote, quoteLabel, children,
  readOnly, replying, onReply, onResolve, busy, form, error, onSelect,
}: {
  /** The card was chosen (focus, quote or reply); the panel keeps which card is the chosen one. */
  onSelect: () => void;
  label: string; number: number; kind: CommentKind | null | undefined; chapter?: string | null;
  selected: boolean; resolved: boolean;
  /** The quoted passage; with `onQuote` it is a button that shows the passage in the text. */
  quote: string | null; onQuote: (() => void) | null; quoteLabel: string;
  /** The comment, the proposed change and the replies. */
  children: ReactNode;
  readOnly: boolean; replying: boolean; onReply: () => void; onResolve: () => void; busy: boolean;
  /** The reply form (shown once "Odgovori" was pressed) and the error line. */
  form: ReactNode; error: ReactNode;
}) {
  const kindLabel = kind === null || kind === undefined ? null : t.kinds[kind];
  return (
    <article className={styles.card} aria-label={label} data-selected={selected} data-state={resolved ? "resolved" : "open"} data-kind={kind ?? undefined} onFocus={onSelect}>
      <header className={styles.head}>
        <span className={styles.number} aria-hidden="true">{number}</span>
        {kindLabel !== null && <b className={styles.kind}>{kindLabel}</b>}
        {chapter !== null && <span className={styles.chapter}>{chapter}</span>}
        <span className={styles.flag} aria-hidden="true"><IconBookmark /></span>
      </header>
      {quote !== null && quote !== "" && (onQuote === null
        ? <p className={styles.quote} data-quote="">{quote}</p>
        : <button type="button" data-quote="" className={`${styles.quote} ${styles.quoteButton}`} aria-label={`${quoteLabel}: ${quote}`} onClick={() => { onSelect(); onQuote(); }}>{quote}</button>)}
      <div className={styles.body}>{children}</div>
      {!readOnly && (
        <div className={styles.actions}>
          {!resolved && <button type="button" aria-expanded={replying} onClick={onReply}><IconComment />{t.reply}</button>}
          <button type="button" disabled={busy} onClick={onResolve}><IconCircleCheck />{resolved ? t.reopen : t.resolveShort}</button>
        </div>
      )}
      {replying && !resolved && form}
      {error}
    </article>
  );
}
