"use client";

// The top bar of the replay window, after the approved prototype: the mark and the title on the left; compare, search, the
// text alone, the look and help, then the close button on the right. The tools only call the callbacks they are given.
// No role="group" here: the first group of the window is the deck.
import type { ReactNode, Ref } from "react";

import { displayMessages as dm } from "./display.messages.hr";
import { KindIcon } from "./KindIcon";
import { n09Messages as m } from "./messages.hr";
import styles from "./TopBar.module.css";

const svg = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, focusable: false } as const;

export function TopBar({ review, compare, onCompare, note, onSearch, onLook, onHelp, onTextOnly, textOnly = false, theme, closeRef, onClose }: {
  review?: ReactNode;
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
          <svg className={styles.mark} viewBox="0 0 46 40" aria-hidden="true" focusable="false" fill="none">
            <path fill="currentColor" d="M1 1 28.5 16.2 23 22 13 16Z" />
            <path fill="currentColor" opacity=".69" d="m13.3 17.4 10.1 6.2-5.3 3.1Z" />
            <path fill="currentColor" d="M5 38 24.7 22.2l7.8-8.3c1.7-1.6 3.3-2.1 5.3-1.1l6.5 2-6.1 1.4-8 9.2L17.6 29l-1.2 8.6-2.4-6.8z" />
            <path fill="currentColor" opacity=".77" d="m22.5 11.6 6.1 3.4 3.4-3.4 4.5-9.5z" />
          </svg>
          <span>{m.barBrand}</span>
        </span>
        <h2 className={styles.title}>{m.barTitle}</h2>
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
          <button type="button" className={styles.btn} aria-pressed={textOnly} aria-label={textOnly ? dm.textOnlyOff : m.barTextOnly} title={textOnly ? dm.textOnlyOff : m.barTextOnly} onClick={onTextOnly}>
            <svg {...svg}><path d="M4 7h16M4 12h16M4 17h10" /></svg>
            <span className={styles.text}>{textOnly ? dm.textOnlyOff : m.barTextOnly}</span>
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
