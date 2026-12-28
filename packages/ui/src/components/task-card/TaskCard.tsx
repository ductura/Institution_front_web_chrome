"use client";

import { memo, useCallback, useId, useState, type ReactNode } from "react";

import { LinkArrow } from "../link-arrow";
import styles from "./TaskCard.module.css";

const DAY = 24 * 60 * 60 * 1000;
/** The span the bar measures: a full bar is two weeks or more left, an empty one the deadline itself. */
const SPAN = 14 * DAY;

export type TimeLeftLabels = {
  /** "Još {n}", with the days already counted in words ("3 dana"). */
  days: (days: number) => string;
  /** "Još {h} h {m} min", in the last day. */
  hours: (hours: number, minutes: number) => string;
};

export type TimeLeft = { share: number; text: string; near: boolean };

/** The time left to a deadline for the bar under the card's link; null once passed or unreadable. */
export function timeLeftOf(dueAt: string, now: number, labels: TimeLeftLabels): TimeLeft | null {
  const left = Date.parse(dueAt) - now;
  if (Number.isNaN(left) || left <= 0) return null;
  const minutes = Math.floor(left / 60000);
  return {
    share: Math.min(1, left / SPAN),
    text: left < DAY ? labels.hours(Math.floor(minutes / 60), minutes % 60) : labels.days(Math.ceil(left / DAY)),
    near: left < 2 * DAY,
  };
}

// A list render can pass fresh TimeLeft objects even when the displayed values are unchanged.
const Bar = memo(function Bar({ share, near, text }: TimeLeft) {
  // Write through CSSOM at commit, before the first paint of the bar.
  const fill = useCallback((node: HTMLSpanElement | null) => {
    node?.style.setProperty("--left", String(share));
  }, [share]);
  return (
    <span className={styles.time} data-near={near || undefined} aria-hidden="true">
      <span className={styles.track}><span ref={fill} className={styles.fill} /></span>
      <span className={styles.left}>{text}</span>
    </span>
  );
});

export type TaskCardProps = {
  /** The course hue, 0 to 5; the same course keeps its hue on every page. */
  slot?: number;
  /** The deadline's calendar leaf: the day over the short month; "near" warm, "late" red. */
  leaf?: { day: string; month: string; tone?: "near" | "late" } | null;
  title: ReactNode;
  /** When the title is a page's heading (a course in "Moji kolegiji"): its level and the id a section names itself by. */
  heading?: { level: 2 | 3; id: string };
  /** The one line under the title: the state and the deadline, said once. */
  meta?: ReactNode;
  /** The course, first on the line under the title (when the page does not already say it in a heading). */
  course?: ReactNode;
  /** The state (a tag or a word), last on the line, after the deadline in `meta`. */
  state?: ReactNode;
  metaId?: string;
  /** The card's one link (`TaskCardLink`). */
  action?: ReactNode;
  /** The bar under the link (`timeLeftOf`); for the eye only, the line says the deadline. */
  time?: TimeLeft | null;
  /** What opens in place under the card; without it there is no chevron. */
  details?: ReactNode;
  /** The chevron's name ("Pojedinosti zadatka: Esej"). */
  detailsLabel?: string;
  /** The id of the region the chevron opens. */
  detailsId?: string;
  /** A list can own expansion so a history visit restores the same open cards. */
  expansion?: { open: boolean; onChange: (open: boolean) => void };
  /** Quiet controls beside the chevron (the pin of "Moji zadaci"). */
  tools?: ReactNode;
  /** What stays open under the card, always seen (the supplements and disputes of a summary's event). */
  foot?: ReactNode;
  /** The element the card is: an `li` in a `TaskCardList`, else a `div`. */
  as?: "li" | "div";
  hidden?: boolean;
  /** The page's own data attributes on the card (a row's kind and id that its tests and scripts find it by). */
  marks?: Record<`data-${string}`, string>;
};

/**
 * Daniel 8. 12.: the task card of the whole app, the home's "Moji zadaci" card: a glass card tinted in the
 * course hue, the deadline's leaf, the title in the reading serif with one line under it, one link with the
 * time left under it, and everything else behind a chevron.
 */
export function TaskCard({ slot, leaf, title, heading, meta, course, state, metaId, action, time, details, detailsLabel, detailsId, expansion, tools, foot, as: Item = "div", hidden, marks }: TaskCardProps) {
  const toggleId = useId();
  const [localOpen, setOpen] = useState(false);
  const open = expansion?.open ?? localOpen;
  // A part that is not given is not drawn and keeps no column: the card closes up around the parts it has.
  const hasLine = Boolean(course || meta || state);
  const hasTools = Boolean(details || tools);
  const hasActions = Boolean(action || time);
  const Title = heading === undefined ? "span" : heading.level === 2 ? "h2" : "h3";
  return (
    <Item {...marks} hidden={hidden} className={styles.card} data-slot={slot} data-u={leaf?.tone}
      data-nl={leaf ? undefined : ""} data-nt={hasTools ? undefined : ""}>
      {leaf ? (
        <span className={styles.disc} aria-hidden="true">
          <span className={styles.cal} data-tone={leaf.tone}><b>{leaf.day}</b><small>{leaf.month}</small></span>
        </span>
      ) : null}
      <div className={styles.body}>
        <Title className={styles.title} id={heading?.id}>
          {details && typeof title === "string" ? (
            <label className={styles.titleButton} htmlFor={toggleId}>{title}</label>
          ) : title}
        </Title>
        {hasLine ? <span className={styles.when} id={metaId}>{course}{meta}{state}</span> : null}
      </div>
      {hasTools ? <span className={styles.tools}>
        {details ? (
          <button type="button" id={toggleId} className={styles.more} aria-expanded={open} aria-controls={detailsId}
            aria-label={detailsLabel} title={detailsLabel} onClick={() => expansion ? expansion.onChange(!open) : setOpen(was => !was)}>
            <svg className={styles.chev} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6" /></svg>
          </button>
        ) : null}
        {tools}
      </span> : null}
      {hasActions ? <span className={styles.actions}>
        {action}
        {time ? <Bar share={time.share} near={time.near} text={time.text} /> : null}
      </span> : null}
      {open && details ? <div data-unfold="" className={styles.details} id={detailsId} role="region" aria-label={detailsLabel}>{details}</div> : null}
      {foot ? <div className={styles.foot}>{foot}</div> : null}
    </Item>
  );
}

/** The card's one link: gold for the first thing to do, quiet glass for the rest. It goes to another page, so it
 * carries the → (DIZ-POVEZNICE-STRELICE); `arrow={false}` for a link that downloads a file instead. */
export function TaskCardLink({ href, tone = "primary", arrow = true, children, ...aria }: {
  href: string; tone?: "primary" | "secondary"; arrow?: boolean; children: ReactNode; "aria-label"?: string; "aria-describedby"?: string;
}) {
  return <a className={styles.open} data-tone={tone} href={href} {...aria}>{children}{arrow ? <LinkArrow /> : null}</a>;
}

/** The cards of one group, one under another. */
export function TaskCardList({ label, children }: { label?: string; children: ReactNode }) {
  return <ul role="list" aria-label={label} className={styles.list}>{children}</ul>;
}

/** A group's heading: the dot in the group's hue, the name, its count in a capsule and a hairline on to the right. */
export function TaskGroupHead({ id, slot, name, count, level = 2 }: { id?: string; slot?: number; name: ReactNode; count?: number; level?: 2 | 3 }) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <div className={styles.gtop} data-slot={slot}>
      <Heading className={styles.ghead} id={id}>
        <span className={styles.dot} aria-hidden="true" />
        {name}
        {/* The count is for the eye; the list under the heading says how many. */}
        {count === undefined ? null : <span className={styles.gcount} aria-hidden="true">{count}</span>}
      </Heading>
    </div>
  );
}
