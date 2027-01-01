import { Details } from "@ductura/ui";
import type { ReactNode } from "react";

import styles from "./record-limits.module.css";
import { useRecordLimitsWords } from "./words";

/** The end of every view of a record: closed until asked for, so the view itself stays the first thing seen. */
export function RecordLimits({ open, flat, saysClipboard, children }: { /** Printed whole. */ open?: true; /** A heading with rows and no box. */ flat?: true; /** The page already says what is taken from the clipboard. */ saysClipboard?: true; /** What the page says about this record before the limits of every record. */ children?: ReactNode }) {
  const t = useRecordLimitsWords();
  return (
    <Details summary={t.title} data-record-limits="" open={open} className={flat ? styles.flat : undefined}>
      {children}
      {([[t.notSeen, saysClipboard ? t.notSeenItems.filter((item) => item !== t.clipboard) : t.notSeenItems], [t.notShown, t.notShownItems]] as const).map(([lead, items]) => (
        <div key={lead}><p><strong>{lead}:</strong></p><ul className={styles.rows}>{items.map((item) => <li key={item}>{item}</li>)}</ul></div>
      ))}
      <p>{t.partial}</p>
      <p>{t.person}</p>
    </Details>
  );
}
