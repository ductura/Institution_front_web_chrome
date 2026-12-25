import type { ReactNode } from "react";

import styles from "./Notebook.module.css";

/** The notebook of a course in its colour (`data-slot` above it, inside a look page); what it says stands on its paper label. */
export function Notebook({ children, size = "small" }: { children?: ReactNode; size?: "small" | "large" }) {
  return (
    <span className={styles.book} data-size={size}>
      <span className={styles.label}>{children ?? <span className={styles.blank} aria-hidden="true"><i /><i /></span>}</span>
    </span>
  );
}
