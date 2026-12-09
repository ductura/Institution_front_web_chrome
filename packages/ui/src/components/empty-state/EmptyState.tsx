import type { ReactNode } from "react";

import styles from "./EmptyState.module.css";

export type EmptyStateProps = {
  /** One short sentence: what is not here yet. */
  text: ReactNode;
  /** An optional way on (a link or a button), natural width, under the sentence. */
  action?: ReactNode;
};

/** The one empty state of the app: a quiet centred sentence and an optional way on, in the glass card. */
export function EmptyState({ text, action }: EmptyStateProps) {
  return (
    <div className={styles.card}>
      <p className={styles.text}>{text}</p>
      {action ?? null}
    </div>
  );
}
