"use client";

import { useId, useLayoutEffect, useRef, type ReactNode } from "react";

import { SegmentedControl } from "../segmented/SegmentedControl";
import styles from "./Calm.module.css";

/**
 * DIZ-MIRNO-0 (Daniel 13. 12.): the calm page of "Moji zadaci" as parts for the whole app. A page is ordinary
 * and calm; `Highlight` is only for a page that truly has one most important thing, and a table stays where
 * there are many items and it reads better. The header with the date is `PageFrame` with `align="start"` and
 * the date as its `lede`.
 */

/** The count rolls through a registered integer property; the real number stays for assistive technology. */
function Count({ n }: { n: number }) {
  // Set through the CSSOM, not a style attribute: the page policy is `style-src 'self'`, which drops inline styles.
  const ref = useRef<HTMLSpanElement>(null);
  // Before the first paint: set later, the first style would hold 0 and the number would roll up from it (a frame
  // caught early reads "0" for every view); set here, the number starts at its value and rolls only when it changes.
  useLayoutEffect(() => { ref.current?.style.setProperty("--calm-n", String(n)); }, [n]);
  return (
    <>
      <span ref={ref} className={styles.num} aria-hidden="true" />
      <span className={styles.sr}>{`, ${n}`}</span>
    </>
  );
}

export type CalmFilter = {
  readonly value: string;
  readonly label: string;
  readonly count: number;
  readonly disabled?: boolean;
};

export type CalmFiltersProps = {
  /** The group's name for assistive technology ("Prikaz zadataka"). */
  readonly label: string;
  readonly filters: readonly CalmFilter[];
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly className?: string;
};

/** The views on our sliding switch, each with its count; the chosen one in the page's quiet gold. */
export function CalmFilters({ label, filters, value, onChange, className }: CalmFiltersProps) {
  return (
    <SegmentedControl
      slide
      className={[styles.filters, className].filter(Boolean).join(" ")}
      label={label}
      value={value}
      onChange={onChange}
      options={filters.map((filter) => ({ value: filter.value, label: <>{filter.label}<Count n={filter.count} /></>, disabled: filter.disabled }))}
    />
  );
}

export type CalmGroupProps = {
  readonly heading: ReactNode;
  /** How many rows the group holds: quiet to the eye, said after the name for assistive technology. */
  readonly count?: number;
  /** The count as words for assistive technology ("3 zadatka"); without it the number is read alone. */
  readonly countText?: (n: number) => string;
  /** A quiet note at the end of the head ("2 od 5 predano"). */
  readonly note?: ReactNode;
  /** The group folds under its head (open at first); off for a group that always shows. */
  readonly foldable?: boolean;
  readonly open?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  /** The head's heading level (3 by default); 2 when the group sits right under the page's h1. */
  readonly headingLevel?: 2 | 3;
  readonly children: ReactNode;
};

/** A group of rows under a head that runs on as a hairline; it folds by default. */
export function CalmGroup({ heading, count, countText, note, foldable = true, open = true, onOpenChange, headingLevel = 3, children }: CalmGroupProps) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const headingId = useId();
  const head = (
    <>
      {foldable ? <svg className={styles.chev} viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m6 9 6 6 6-6" /></svg> : null}
      <Heading id={headingId} className={styles.heading}>
        {heading}
        {count === undefined ? null : <>
          <span className={styles.count} aria-hidden="true">{count}</span>
          <span className={styles.sr}>{`, ${countText === undefined ? count : countText(count)}`}</span>
        </>}
      </Heading>
      {note === undefined ? null : <span className={styles.note}>{note}</span>}
      <span className={styles.rule} aria-hidden="true" />
    </>
  );
  return foldable ? (
    <details className={styles.group} open={open} onToggle={event => onOpenChange?.(event.currentTarget.open)}>
      <summary className={styles.head}>{head}</summary>
      {children}
    </details>
  ) : (
    <section className={styles.group} aria-labelledby={headingId}>
      <div className={styles.head}>{head}</div>
      {children}
    </section>
  );
}

export type CalmRowsProps = {
  readonly children: ReactNode;
  /** The list's accessible name, when no heading above names it. */
  readonly label?: string;
  /** A little denser, for a long list. */
  readonly dense?: boolean;
};

/** The list the calm rows sit in; the explicit role keeps the list for a screen reader without markers. */
export function CalmRows({ children, label, dense = false }: CalmRowsProps) {
  return <ul role="list" aria-label={label} className={styles.rows} data-dense={dense || undefined}>{children}</ul>;
}

export type CalmRowProps = {
  /** The row's title, in the reading serif. */
  readonly title: ReactNode;
  /** The muted line under the title: the course, the state, the deadline, said once and unboxed. */
  readonly meta?: ReactNode;
  /** Before the text: a date leaf or an icon, for the eye. */
  readonly lead?: ReactNode;
  /** The right column before the actions: a time over its day. */
  readonly trail?: ReactNode;
  /** The row's actions; at most one of them filled, and only for the main action. */
  readonly actions?: ReactNode;
  /** What opens under the row (instructions, a form). */
  readonly details?: ReactNode;
  /** Extra attributes for the host's own styling (a course hue). */
  readonly className?: string;
  /** Extra data attributes on the row (a test hook). */
  readonly marks?: Record<`data-${string}`, string>;
  /** Makes the title a real heading of this level, for lists whose items are named things (courses). */
  readonly headingLevel?: 2 | 3 | 4;
};

/** One calm row on a hairline. */
export function CalmRow({ title, meta, lead, trail, actions, details, className, marks, headingLevel }: CalmRowProps) {
  const Title = headingLevel === undefined ? "span" : (`h${headingLevel}` as "h2" | "h3" | "h4");
  return (
    <li {...marks} className={[styles.row, className].filter(Boolean).join(" ")} data-lead={lead === undefined ? undefined : ""} data-trail={trail === undefined ? undefined : ""}>
      {lead === undefined ? null : <span className={styles.lead}>{lead}</span>}
      <span className={styles.body}>
        <Title className={styles.title}>{title}</Title>
        {meta === undefined ? null : <span className={styles.meta}>{meta}</span>}
      </span>
      {trail === undefined ? null : <span className={styles.trail}>{trail}</span>}
      {actions === undefined ? null : <span className={styles.actions}>{actions}</span>}
      {details === undefined ? null : <div className={styles.details}>{details}</div>}
    </li>
  );
}

export type HighlightProps = {
  /** The surface's own name, also its accessible name ("Sljedeći rok"). */
  readonly label: ReactNode;
  /** A small icon before the label, for the eye. */
  readonly icon?: ReactNode;
  readonly title: ReactNode;
  readonly meta?: ReactNode;
  /** The right column behind a hairline: a large time, a figure. */
  readonly aside?: ReactNode;
  readonly actions?: ReactNode;
  readonly details?: ReactNode;
  /** The id that ties the label to the region; give one when the page has more than one highlight. */
  readonly id?: string;
};

/**
 * The one highlighted surface of a page: a warm card a step above the page with its own ink. Use it only
 * where the page truly has one most important thing; otherwise leave the page ordinary (Daniel 13. 12.).
 */
export function Highlight({ label, icon, title, meta, aside, actions, details, id: given }: HighlightProps) {
  // Each Highlight gets its own id unless one is given, so two on a page never share a heading.
  const auto = useId();
  const id = given ?? auto;
  return (
    <section className={styles.highlight} aria-labelledby={id} data-aside={aside === undefined ? undefined : ""}>
      <span className={styles.body}>
        <span className={styles.label} id={id}>{icon}{label}</span>
        <span className={styles.title}>{title}</span>
        {meta === undefined ? null : <span className={styles.meta}>{meta}</span>}
      </span>
      {aside === undefined ? null : <span className={styles.aside}>{aside}</span>}
      {actions === undefined ? null : <span className={styles.actions}>{actions}</span>}
      {details === undefined ? null : <div className={styles.details}>{details}</div>}
    </section>
  );
}
