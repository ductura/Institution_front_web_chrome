import type { ReactNode } from "react";

import styles from "./Fold.module.css";

export type FoldProps = {
  readonly title: string;
  /** The short state on the right of the line ("Potvrđena", "Nema lijepljenja iznad praga."). */
  readonly state?: ReactNode;
  readonly stateId?: string;
  readonly explanation?: string;
  /** An extra class for the state, e.g. the error colour of what could not be read. */
  readonly stateClass?: string;
  readonly tag?: ReactNode;
  /** An h3, for the summary's sections; a plain label for the checks. */
  readonly heading?: boolean;
  /** Open from the start: what asks for the student's attention or action is never folded away. */
  readonly open?: boolean;
  readonly children?: ReactNode;
};

/**
 * Daniel 11. 12. (WEB-PREDAJA-SAZETO): one line per section with its state on the right, the details
 * folded under it and opened on demand. Nothing is removed, only folded, so the student and the teacher
 * still read the same text (PRODUCT §5 rule 5). Native details and summary: Enter and Space open it.
 * Without details the line stands alone and opens nothing.
 */
export default function Fold({ title, state, stateId, explanation, stateClass, tag, heading = false, open = false, children }: FoldProps) {
  const head = (
    <>
      {heading ? <h3 className={styles.title}>{title}</h3> : <span className={styles.title}>{title}</span>}
      {tag}
      {state !== undefined && <span className={stateClass ? `${styles.state} ${stateClass}` : styles.state} id={stateId}>{state}</span>}
    </>
  );
  if (children === undefined || children === null || children === false) {
    return <section className={styles.fold}><div className={styles.line}>{head}</div></section>;
  }
  return (
    <section className={styles.fold}>
      <details open={open || undefined}>
        <summary className={styles.line}>{head}</summary>
        <div className={styles.body}>{children}</div>
      </details>
      {explanation && <p className="meta">{explanation}</p>}
    </section>
  );
}
