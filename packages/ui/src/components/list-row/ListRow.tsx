import type { ReactNode } from "react";

import styles from "./ListRow.module.css";

export type ListRowsProps = {
  children: ReactNode;
  /** The list's accessible name ("Predaje ovog tjedna"). */
  label?: string;
  /** "rule" (default): rows split by a 1 px rule. "card": each row its own glass card, like the home's task card (wave 1). */
  look?: "rule" | "card";
};

/**
 * The list the rows sit in (7A): a `<ul>` with an explicit role, so a screen reader keeps the
 * list when the markers are removed. Rows are separated by a 1 px rule, none after the last.
 */
export function ListRows({ children, label, look = "rule" }: ListRowsProps) {
  return (
    <ul role="list" aria-label={label} className={styles.rows} data-look={look === "card" ? "card" : undefined}>
      {children}
    </ul>
  );
}

export type ListRowProps = {
  /** The primary text. */
  name: ReactNode;
  /** The muted line under the name (a course, a date). */
  meta?: ReactNode;
  /** A status pill: pass a `<Tag>` or a `<StateTag>`, so the state is never colour alone. */
  status?: ReactNode;
  /** One action on the right (a `<Button>` or a link). Its target is at least 44 px; under 640 px it goes under the text. */
  action?: ReactNode;
};

/**
 * A list row (7A): name, muted meta line, optional status pill, optional action. The height and
 * the text size follow the density of the role (`--dens-row`, `--dens-text`).
 */
export function ListRow({ name, meta, status, action }: ListRowProps) {
  return (
    <li className={styles.row}>
      <div className={styles.text}>
        <span className={styles.name}>{name}</span>
        {meta ? <span className={styles.meta}>{meta}</span> : null}
      </div>
      {status ? <div className={styles.status}>{status}</div> : null}
      {action ? <div className={styles.action}>{action}</div> : null}
    </li>
  );
}
