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
  /** Left out while it is not known: nothing is shown then, no zero and no dash. */
  readonly count?: number;
  readonly disabled?: boolean;
};

export type CalmFiltersProps = {
  /** The group's name for assistive technology ("Prikaz zadataka"). */
  readonly label: string;
  readonly filters: readonly CalmFilter[];
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** At the end of the same line: how the list is sorted, as text. */
  readonly end?: ReactNode;
  readonly className?: string;
};

/** The views as a row of words, each with its count, over one hairline; a gold line slides under the chosen one. */
export function CalmFilters({ label, filters, value, onChange, end, className }: CalmFiltersProps) {
  return (
    <div className={[styles.bar, className].filter(Boolean).join(" ")}>
      <SegmentedControl
        slide
        className={styles.filters}
        label={label}
        value={value}
        onChange={onChange}
        options={filters.map((filter) => ({ value: filter.value, label: <>{filter.label}{filter.count === undefined ? null : <Count n={filter.count} />}</>, disabled: filter.disabled }))}
      />
      {end === undefined ? null : <span className={styles.end}>{end}</span>}
    </div>
  );
}

export type RowActionProps = {
  readonly children: ReactNode;
  /** The full name for assistive technology, when the word alone does not say what it opens ("Otvori rad Esej"). */
  readonly label?: string;
  readonly disabled?: boolean;
  /** The action runs: it stays in its place and keeps the focus, but does nothing until it is done. */
  readonly busy?: boolean;
  /** Extra data attributes (a test hook). */
  readonly marks?: Record<`data-${string}`, string>;
} & ({ readonly href: string } | { readonly onClick: () => void });

/** A failure's sentence without its closing "Pokušajte ponovno.": the action beside it already says that. */
export function besideRetry<T>(text: T): T | string {
  return typeof text === "string" ? text.replace(/(?<=\S)\s+Pokušajte ponovno\.$/, "") : text;
}

/** The one action of a row, or of a sentence that failed: text in ink with the gold arrow, no frame and no underline. */
export function RowAction(props: RowActionProps) {
  const { children, label, disabled = false, busy = false, marks } = props;
  const says = (
    <>
      {children}
      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M3 8h10M9 4l4 4-4 4" /></svg>
    </>
  );
  if ("href" in props && !disabled && !busy) return <a {...marks} className={styles.go} href={props.href} aria-label={label}>{says}</a>;
  return (
    <button {...marks} type="button" className={styles.go} aria-label={label} disabled={disabled} aria-disabled={busy || undefined}
      onClick={busy || "href" in props ? undefined : props.onClick}>{says}</button>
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
  /**
   * Look A (Daniel 26. 12. 2026.): one line of 56 px, the name in the interface face, one line of details under it,
   * and at the right one datum (`trail`) and one `RowAction`, on a phone too. A chosen row: marks `data-selected`.
   */
  readonly line?: boolean;
};

/** The list the calm rows sit in; the explicit role keeps the list for a screen reader without markers. */
export function CalmRows({ children, label, dense = false, line = false }: CalmRowsProps) {
  return <ul role="list" aria-label={label} className={styles.rows} data-dense={dense || undefined} data-line={line || undefined}>{children}</ul>;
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
      {details === undefined ? null : <div data-unfold="" className={styles.details}>{details}</div>}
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
      {details === undefined ? null : <div data-unfold="" className={styles.details}>{details}</div>}
    </section>
  );
}
