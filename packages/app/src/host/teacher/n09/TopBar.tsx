"use client";

// The top bar of the replay window, after the approved prototype: the mark and the title on the left; compare, search, the
// text alone, the look and help, then the close button on the right. The tools only call the callbacks they are given.
// No role="group" here: the first group of the window is the deck.
import type { ReactNode, Ref } from "react";

import { KindIcon } from "./KindIcon";
import { n09Messages as m } from "./messages.hr";
import styles from "./TopBar.module.css";

const svg = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, focusable: false } as const;

export function TopBar({ review, work, compare, onCompare, note, onSearch, onLook, onHelp, onTextOnly, textOnly = false, theme, closeRef, onClose }: {
  review?: ReactNode;
  /** The work under the title, when the page has read it. */
  work?: string | null;
  compare?: boolean; onCompare?: () => void;
  note?: string | null;
  onSearch?: () => void; onLook?: () => void; onHelp?: () => void; onTextOnly?: () => void; textOnly?: boolean;
  /** A switch of the sheet theme; the replay window keeps it in its settings and gives none. */
  theme?: ReactNode; closeRef: Ref<HTMLButtonElement>; onClose: () => void;
}) {
  return (
    <header className={styles.top}>
      <div className={styles.row}>
        <span className={styles.brand}>
          <svg className={styles.mark} viewBox="0 0 52 46" aria-hidden="true" focusable="false">
            <path fill="#f3d9a1" d="M1 4C13 6 24 11 32 19L38 15Q42 11 46 14L52 15L46 17Q44 21 38 24L28 30L8 45L17 29L4 33L22 22Z" />
            <path fill="#cdab69" d="M1 4L32 19L22 22Z M22 22L39 19L17 29L4 33Z" />
            <path fill="#ac8647" d="M17 29L27 27L8 45Z" />
            <path fill="#e1be7a" d="M21 13L15 0Q31 10 34 17L32 18Z" />
          </svg>
          <span>{m.barBrand}</span>
        </span>
        <span className={styles.divider} aria-hidden="true" />
        <div className={styles.heading}>
          <h2 className={styles.title}>{m.barTitle}</h2>
          {work != null && <p className={styles.work} data-work>{work}</p>}
        </div>
        <div className={styles.tools} role="toolbar" aria-label={m.barTools}>
          {onCompare && <button type="button" className={styles.btn} aria-label="Usporedi verzije" title="Usporedi verzije"
            aria-pressed={compare} onClick={onCompare}>
            <svg {...svg}><rect x="3" y="3" width="18" height="18" rx="2" /><path d="M12 3v18" /></svg>
            <span className={styles.text}>Usporedi</span>
          </button>}
          <button type="button" className={styles.btn} aria-label={m.barSearch} title={m.barSearch} onClick={onSearch}>
            <svg {...svg}><path d="m21 21-4.34-4.34" /><circle cx="11" cy="11" r="8" /></svg>
            <span className={styles.text}>Pretraži</span>
          </button>
          <button type="button" className={`${styles.btn} ${styles.only}`} aria-pressed={textOnly} aria-label={m.barTextOnly} title={m.barTextOnly} onClick={onTextOnly}>
            <svg {...svg}><path d="M12 4v16M4 7V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2M9 20h6" /></svg>
            <span className={styles.text}>{m.barTextOnly}</span>
          </button>
          <button type="button" className={styles.btn} aria-label={m.barLook} title={m.barLook} aria-haspopup="dialog" onClick={onLook}>
            <KindIcon name="look" />
            <span className={styles.text}>{m.barLook}</span>
          </button>
          <button type="button" className={`${styles.btn} ${styles.help}`} aria-label={m.barHelp} title={m.barHelp} onClick={onHelp}>
            <svg {...svg}><circle cx="12" cy="12" r="10" /><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01" /></svg>
          </button>
          {theme !== undefined && <span className={styles.theme}>{theme}</span>}
          <button ref={closeRef} type="button" className={`${styles.btn} ${styles.close}`} onClick={onClose} aria-label={m.popClose} title={m.popClose}>
            <svg {...svg}><path d="M18 6 6 18M6 6l12 12" /></svg>
            <span>{m.popClose}</span>
          </button>
        </div>
      </div>
      {review}
      {note && <p className={styles.note} role="note">{note}</p>}
    </header>
  );
}
