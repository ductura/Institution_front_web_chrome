"use client";

import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from "react";

import { useEscLayer } from "@/components/editor/esc-layers";
import { Icon } from "../../shell/sample-icons";
import styles from "./thread.module.css";

export type ThreadKind = "must" | "sugg" | "praise" | "q" | null;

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
  /** The student's panel shows one comment at a time: the current one whole, a waiting one as its text and chapter (uredjivac-paneli). */
  view?: "current" | "waiting" | undefined;
  /** Makes a waiting card the current one; its whole surface is the button. */
  onOpen?: { label: string; run: () => void } | undefined;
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
  const { id, kind, label, tone = "neutral", state, chapter, active, resolved, moreLabel, quote, onShowQuote, quoteTitle, below, children, foot, menu, number, headExtra, as: Tag = "li", rootProps, view, onOpen } = props;
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (event: Event) => { if (!(event.target instanceof Node && root.current?.contains(event.target))) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  useEscLayer(open, () => setOpen(false), { returnTo: () => root.current?.querySelector<HTMLElement>("[data-card-dots]") ?? null });

  return (
    <Tag ref={root as never} {...rootProps} className={`${styles.thread} ${active ? styles.active : ""}`} data-cid={id} data-comment-kind={kind ?? undefined}
      data-resolved={resolved ? "" : undefined} data-menu={open ? "" : undefined} data-view={view} {...(view === "current" ? { tabIndex: -1 } : {})}>
      {view === "waiting" && onOpen ? <button type="button" className={styles.opener} data-card-open="" aria-label={onOpen.label} onClick={onOpen.run} /> : null}
      <header className={styles.head}>
        <span className={styles.num} aria-hidden="true">{number}</span>
        <span className={styles.label} data-tone={tone}>{label}</span>
        {chapter ? <small className={styles.chapter} data-card-chapter="">{chapter}</small> : null}
        {state ? <span className="visually-hidden">{state}</span> : null}
        {headExtra}
        {menu ? <button type="button" className={styles.dots} data-card-dots="" aria-haspopup="true" aria-expanded={open} aria-label={moreLabel}
          onClick={() => setOpen((on) => !on)}>
          <Icon name="Ellipsis" size={16} />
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
