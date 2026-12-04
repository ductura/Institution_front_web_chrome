import type { ReactNode } from "react";

import { Button } from "../Button";
import styles from "./PageState.module.css";

export type PageStateProps =
  /** Grey bars in the glass card; `label` is read out instead ("Učitavanje…"). */
  | { kind: "loading"; label: string; lines?: number }
  /** Nothing here yet: one centred line, an optional way on (a link or a button). */
  | { kind: "empty"; text: ReactNode; action?: ReactNode }
  /** It did not load: what went wrong and one retry, always "Pokušaj ponovno" from the caller's catalogue. */
  | { kind: "error"; text: ReactNode; retryLabel: string; onRetry: () => void };

/**
 * The three states of a student page (wave 1): loading, empty and error, all in the one glass card
 * of the home, so every page waits, comes up empty and fails the same way.
 */
export function PageState(props: PageStateProps) {
  if (props.kind === "loading") {
    return (
      <div role="status" aria-busy="true" className={styles.card}>
        <span className={styles.hidden}>{props.label}</span>
        {Array.from({ length: Math.max(1, props.lines ?? 3) }, (_, i) => <span key={i} aria-hidden="true" className={styles.bar} />)}
      </div>
    );
  }
  if (props.kind === "empty") {
    return (
      <div className={styles.card} data-center="">
        <p className={styles.text}>{props.text}</p>
        {props.action ?? null}
      </div>
    );
  }
  return (
    <div className={styles.card} data-center="">
      <p role="alert" className={styles.text}>{props.text}</p>
      <Button tone="secondary" onClick={props.onRetry}>{props.retryLabel}</Button>
    </div>
  );
}
