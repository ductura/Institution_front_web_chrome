"use client";

// The top bar of the replay window (REP-1): brand mark and title on the left; search, look, help, text-only, the sheet theme
// and the close button on the right. The four tools only call the optional callbacks they are given; their work is wired in
// by other steps. No role="group" here: the first group of the window is the deck.
import type { ReactNode, Ref } from "react";

import { displayMessages as dm } from "./display.messages.hr";
import { n09Messages as m } from "./messages.hr";
import styles from "./TopBar.module.css";

const svg = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, focusable: false } as const;

export function TopBar({ onSearch, onLook, onHelp, onTextOnly, textOnly = false, theme, closeRef, onClose }: {
  onSearch?: () => void; onLook?: () => void; onHelp?: () => void; onTextOnly?: () => void; textOnly?: boolean;
  /** A switch of the sheet theme; the replay window keeps it in "Aa" (REP-5) and gives none. */
  theme?: ReactNode; closeRef: Ref<HTMLButtonElement>; onClose: () => void;
}) {
  return (
    <header className={styles.top}>
      <div className={styles.row}>
        <span className={styles.brand}>
          <svg className={styles.mark} viewBox="0 0 37 36" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M3 9c8 0 14 5 16 12 2-5 6-9 12-10-3 3-5 6-5 10 3-1 6-3 8-6-1 8-7 14-16 14-7 0-12-5-15-20z" />
          </svg>
          <span>{m.barBrand}<i className={styles.dot}>.</i></span>
        </span>
        <h2 className={styles.title}>{m.barTitle}</h2>
        <div className={styles.tools} role="toolbar" aria-label={m.barTools}>
          <button type="button" className={`${styles.btn} ${styles.search}`} aria-label={m.barSearch} onClick={onSearch}>
            <svg {...svg}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></svg>
            <span className={styles.text}>{m.barSearch}</span>
            <kbd aria-hidden="true">/</kbd>
          </button>
          <button type="button" className={`${styles.btn} ${styles.icon} ${styles.type}`} aria-label={m.barLook} onClick={onLook}>
            <span aria-hidden="true">Aa</span>
          </button>
          <button type="button" className={`${styles.btn} ${styles.icon}`} aria-label={m.barHelp} onClick={onHelp}>
            <svg {...svg}><circle cx="12" cy="12" r="9" /><path d="M9.6 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2 1-1.2 1.8M12 17h.01" /></svg>
          </button>
          <button type="button" className={styles.btn} aria-pressed={textOnly} aria-label={textOnly ? dm.textOnlyOff : m.barTextOnly} onClick={onTextOnly}>
            <svg {...svg}><path d="M4 7h16M4 12h16M4 17h10" /></svg>
            <span className={styles.text}>{textOnly ? dm.textOnlyOff : m.barTextOnly}</span>
          </button>
          {theme !== undefined && <span className={styles.theme}>{theme}</span>}
          <button ref={closeRef} type="button" className={`${styles.btn} ${styles.close}`} onClick={onClose}>{m.popClose}</button>
        </div>
      </div>
    </header>
  );
}
