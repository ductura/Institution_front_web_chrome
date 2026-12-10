import { messagesHr } from "@/lib/i18n/messages.hr";

import styles from "./LiveWorkView.module.css";

const t = messagesHr.recordLimits;

/**
 * What the record cannot show (K-3 text; PLAN-DEMO point 8, D-80 point 3,
 * owner on #87 6266445027 point 3), with the two invented histories of the
 * demo. A fixed text, the same for every work and every reader.
 * `folded` (the teacher's summary page) keeps the lead and the conclusion in
 * sight and opens the two histories on demand; elsewhere they stay open.
 */
export default function RecordLimits({ folded = false }: { folded?: boolean }) {
  const examples = (
    <ul>
      <li>{t.exampleA}</li>
      <li>{t.exampleB}</li>
    </ul>
  );
  return (
    <section className={styles.limits}>
      <h2 id="record-limits-title">{t.title}</h2>
      <p>{t.lead}</p>
      {folded ? (
        <>
          <p>{t.conclusion}</p>
          <details>
            <summary>{t.exampleTitle}</summary>
            {examples}
          </details>
        </>
      ) : (
        <>
          <h3>{t.exampleTitle}</h3>
          {examples}
          <p>{t.conclusion}</p>
        </>
      )}
    </section>
  );
}
