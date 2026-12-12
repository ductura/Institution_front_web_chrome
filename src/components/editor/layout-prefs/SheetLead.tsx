// ED-LIST-ZAGLAVLJE: the kind of work and the course on the sheet, directly above the work's title.
import styles from "../EditorPage.module.css";

export type SheetLead = { readonly kind?: string | undefined; readonly course?: string | undefined };

/** Two short lines in plain letters (no capitals spaced out, no "·"); nothing when neither part is known. */
export function SheetLeadLines({ lead }: { lead: SheetLead | undefined }) {
  const kind = lead?.kind?.trim();
  const course = lead?.course?.trim();
  if (!kind && !course) return null;
  return <p className={styles.lead} data-sheet-lead="">{kind ? <span>{kind}</span> : null}{course ? <span>{course}</span> : null}</p>;
}
