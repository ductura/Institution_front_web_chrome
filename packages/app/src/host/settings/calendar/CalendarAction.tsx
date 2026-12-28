import { LinkArrow } from "@ductura/ui";
import type { ComponentProps } from "react";

import styles from "./CourseChoice.module.css";

/** The quiet action of a row (izgled A): text without a frame; the golden arrow only when it leads on. */
export function CalendarAction({ arrow = false, danger = false, children, ...rest }: Omit<ComponentProps<"button">, "className" | "type"> & {
  readonly arrow?: boolean; readonly danger?: boolean;
}) {
  return (
    <button {...rest} type="button" className={styles.action} data-danger={danger || undefined}>
      <span>{children}</span>
      {arrow ? <span className={styles.arrow} aria-hidden="true"><LinkArrow /></span> : null}
    </button>
  );
}
