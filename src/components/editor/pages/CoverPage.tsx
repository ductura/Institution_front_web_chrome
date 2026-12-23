import styles from "./CoverPage.module.css";
import type { Cover } from "./cover";
import { pagesMessages as t } from "./messages.hr";

/** The cover as it appears on the sheet: one centred page, typeface and size from the page format. */
export function CoverPage({ cover }: { cover: Cover }) {
  return (
    <section aria-label="Naslovnica" className={styles.cover}>
      <p className={styles.top}>
        {cover.university}{cover.university && cover.unit && <br />}{cover.unit}
        {cover.study && (cover.university || cover.unit) && <br />}{cover.study}
      </p>
      <div>
        <p className={styles.name}>{cover.student}</p>
        <h1>{cover.title}</h1>
        <p className={styles.kind}>{cover.kind}</p>
        {cover.mentor && <p className={styles.mentor}>{t.mentorLabel} {cover.mentor}</p>}
      </div>
      <p className={styles.bottom}>{[cover.place, cover.date].filter(Boolean).join(", ")}</p>
    </section>
  );
}
