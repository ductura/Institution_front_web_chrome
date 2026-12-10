import type { ReactNode } from "react";

import styles from "./frame.module.css";

/**
 * A closed group of cards on the live work page: one line that names what is inside, opened on demand,
 * so the page shows the text and the comments first. Native details and summary: Enter and Space open it.
 */
export default function WorkFold({ summary, children }: { summary: string; children: ReactNode }) {
  return (
    <details className={styles.fold}>
      <summary>{summary}</summary>
      <div className={styles.foldBody}>{children}</div>
    </details>
  );
}
