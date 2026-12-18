"use client";

import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from "react";

import styles from "./thread.module.css";

export type ThreadKind = "must" | "sugg" | "praise" | "question" | null;

export type ThreadCardProps = {
  id: string;
  /** Kind of the comment; picks the accent of the card (sample `.thread`, `.edit`, `.good`). */
  kind: ThreadKind;
  /** The coloured word beside the number. */
  label: string;
  tone?: "neutral" | "warn" | "err";
  /** State words that the sample does not show; kept for assistive technology. */
  state?: string;
  chapter?: string | null;
  active?: boolean;
  resolved?: boolean;
  /** Label of the "more" button. */
  moreLabel: string;
  /** The quote of the card; `onShowQuote` makes it the "show in text" button. */
  quote?: ReactNode;
  onShowQuote?: () => void;
  /** Tooltip of the quote (the whole text when the quote is cut). */
  quoteTitle?: string;
  /** Content below the foot (the teacher's reply form). */
  below?: ReactNode;
  /** Body, suggestion, replies, linked places and forms, in order. */
  children?: ReactNode;
  /** The row under the card ("Odgovori", "Doradi", or the reply form). */
  foot?: ReactNode;
  /** The actions kept in the "more" menu; they stay in the DOM and open with the button. */
  menu?: ReactNode;
  /** The number of the card when the container owns the numbering (the teacher's thread numbers); otherwise the list counts. */
  number?: number;
  /** Extra buttons of the head, before the "more" button (the teacher's plan pin). */
  headExtra?: ReactNode;
  /** `article` for containers that are not lists (the teacher's studio panel). */
  as?: "li" | "article";
  /** Attributes of the root for containers that make the whole card the click target. */
  rootProps?: HTMLAttributes<HTMLElement> & Record<`data-${string}`, string | number | boolean | undefined>;
};

/**
 * One thread of the Mentor panel, the same for the student, the teacher and the student's mentor view.
 * Role differences are only in what the container passes as `foot` and `menu` (sample `card(c)`, workspace.js).
 */
export function ThreadCard(props: ThreadCardProps) {
  const { id, kind, label, tone = "neutral", state, chapter, active, resolved, moreLabel, quote, onShowQuote, quoteTitle, below, children, foot, menu, number, headExtra, as: Tag = "li", rootProps } = props;
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        root.current?.querySelector<HTMLButtonElement>("[data-card-dots]")?.focus();
        setOpen(false);
      } else if (!(event.target instanceof Node && root.current?.contains(event.target))) setOpen(false);
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", away);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", away); };
  }, [open]);

  return (
    <Tag ref={root as never} {...rootProps} className={`${styles.thread} ${active ? styles.active : ""}`} data-cid={id} data-comment-kind={kind ?? undefined}
      data-resolved={resolved ? "" : undefined} data-menu={open ? "" : undefined}>
      <header className={styles.head}>
        <span className={styles.num} aria-hidden="true">{number}</span>
        <span className={styles.label} data-tone={tone}>{label}</span>
        {chapter ? <small className={styles.chapter} data-card-chapter="">{chapter}</small> : null}
        {state ? <span className="visually-hidden">{state}</span> : null}
        {headExtra}
        {menu ? <button type="button" className={styles.dots} data-card-dots="" aria-haspopup="true" aria-expanded={open} aria-label={moreLabel}
          onClick={() => setOpen((on) => !on)}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="currentColor"><circle cx="3" cy="8" r="1.4" /><circle cx="8" cy="8" r="1.4" /><circle cx="13" cy="8" r="1.4" /></svg>
        </button> : null}
      </header>
      {quote != null ? (onShowQuote
        ? <button type="button" className={styles.quote} data-card-quote="" title={quoteTitle} onClick={onShowQuote}>{quote}</button>
        : <p className={styles.quote} data-card-quote="" title={quoteTitle}>{quote}</p>) : null}
      {children}
      <div className={styles.foot}>{foot}</div>
      {below}
      {menu ? <div className={styles.menu} hidden={!open} onClick={(event) => { if ((event.target as Element).closest("button")) setOpen(false); }}>{menu}</div> : null}
    </Tag>
  );
}
