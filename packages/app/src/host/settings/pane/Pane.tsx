import type { ReactNode } from "react";

import styles from "./settings.module.css";

/**
 * One section of the settings: its serif title, a quiet line, and rows with the name on the left and the control on
 * the right. The same for every role and section, so a section holds only its own words and controls.
 */
export function Pane({ title, hint, children }: { title: string; hint?: ReactNode; children?: ReactNode }) {
  return (
    <div className={styles.pane}>
      <h2>{title}</h2>
      {hint === undefined ? null : <p className={styles.lead}>{hint}</p>}
      {children}
    </div>
  );
}

/** Rows of the shared fields (Select, TextField, Checkbox): the field's own label and note go left, the control right. */
export function Rows({ children }: { children: ReactNode }) {
  return <div className={styles.rows}>{children}</div>;
}

/** A row whose control is not a shared field: the visible name and the note on the left. */
export function Row({ name, note, children }: { name: string; note?: string | undefined; children: ReactNode }) {
  return (
    <div className={styles.own}>
      {/* The control names itself for assistive technology with the same words. */}
      <p aria-hidden="true">{name}</p>
      {note === undefined ? null : <p data-note="">{note}</p>}
      <div>{children}</div>
    </div>
  );
}
