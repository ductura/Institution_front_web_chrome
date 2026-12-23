import styles from "./CoverPage.module.css";
import type { Cover } from "./cover";
import { pagesMessages as t } from "./messages.hr";

/** The line at the foot of the cover while it can be edited (prototype `.cv-note`): the data button and what the rules say. */
export type CoverNote = { readonly rule: string | null; readonly onEdit: () => void };

/** The line under the title page, the same for the general and the faculty's layout. */
export function CoverNoteLine({ text, onEdit }: { text: string; onEdit: () => void }) {
  return (
    <div className={styles.note}>
      <button type="button" className={styles.noteLink} onClick={onEdit}>{t.coverEdit}</button>
      <span>{text}</span>
    </div>
  );
}

/** The cover as it appears on the sheet: one centred page, typeface and size from the page format. */
export function CoverPage({ cover, note }: { cover: Cover; note?: CoverNote }) {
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
      {note && <CoverNoteLine text={note.rule ? `${t.coverRuleIs} ${note.rule}` : t.coverGeneral} onEdit={note.onEdit} />}
    </section>
  );
}
