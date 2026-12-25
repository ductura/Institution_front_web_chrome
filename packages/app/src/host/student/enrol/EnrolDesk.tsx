import type { ReactNode } from "react";

import { Notebook } from "../courses/Notebook";
import styles from "./Enrol.module.css";

/** One step of the enrolment and beside it the notebook of the course: its label carries the typed code, then the course's name. */
export function EnrolDesk({ code, course, slot, children }: { code?: string; course?: string; slot?: number; children: ReactNode }) {
  return (
    <div className={styles.desk}>
      <div>
        <div className={styles.step}>{children}</div>
        <div className={styles.book} data-slot={slot} aria-hidden="true">
          <Notebook size="large">{course ? <b className={styles.name}>{course}</b> : code ? <span className={styles.code}>{code}</span> : undefined}</Notebook>
        </div>
      </div>
    </div>
  );
}
