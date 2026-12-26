import type { ReactNode } from "react";

import { RowAction, besideRetry } from "../calm";
import { EmptyState } from "../empty-state";
import styles from "./PageState.module.css";

export type PageStateProps =
  /** Grey bars in place of the content; `label` is read out instead ("Učitavanje…"). */
  | { kind: "loading"; label: string; lines?: number }
  /** Nothing here yet: one centred line, an optional way on (a link or a button). */
  | { kind: "empty"; text: ReactNode; action?: ReactNode }
  /** It did not load: what went wrong and one action, always "Pokušaj ponovno" from the caller's catalogue. */
  | { kind: "error"; text: ReactNode; retryLabel: string; onRetry: () => void };

/**
 * The three states of a page: loading, empty and error, in place of the content, so every page waits, comes up
 * empty and fails the same way. A failure is a sentence and its action beside it (look A), never a lone button.
 */
export function PageState(props: PageStateProps) {
  if (props.kind === "loading") {
    return (
      <div role="status" aria-busy="true" className={styles.loading}>
        <span className={styles.hidden}>{props.label}</span>
        {Array.from({ length: Math.max(1, props.lines ?? 3) }, (_, i) => <span key={i} aria-hidden="true" className={styles.bar} />)}
      </div>
    );
  }
  if (props.kind === "empty") {
    return <EmptyState text={props.text} action={props.action} />;
  }
  return (
    <div className={styles.failed}>
      <p role="alert" className={styles.text}>{besideRetry(props.text)}</p>
      <RowAction onClick={props.onRetry}>{props.retryLabel}</RowAction>
    </div>
  );
}
