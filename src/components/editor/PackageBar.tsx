"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { pluralHr } from "../../lib/i18n/hr";
import { messagesHr as t } from "../../lib/i18n/messages.hr";

import styles from "./PackageBar.module.css";

const words = (n: number) => `${n} ${pluralHr(n, "riječ", "riječi", "riječi")}`;
const MORE = "Više o stanju rada";
const PROFILE = "Lekta";

/** Package icons (lucide, ISC): a bar chart and a graduation cap, 14 px, drawn in the bar's ink. */
const Icon = ({ d }: { d: readonly string[] }) => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {d.map((path) => <path key={path} d={path} />)}
  </svg>
);

/**
 * STUD-3 (package `bottom()`): the status bar as the student package draws it. At the left the word count with its bar
 * icon, a rule and the profile label; at the right the text size and the two tools (the acts "Što se bilježi" and "Poruka sebi",
 * drawn as icons by the bar's CSS); the rest (save state, what is left to check, the range, the selection) is in "..." at the very end.
 */
export default function PackageBar({ words: count, chip, said, zoom, afterSave, trailing, scope, announce, children }: {
  words: number | null;
  chip: ReactNode;
  said: string | null;
  zoom: ReactNode;
  afterSave?: ReactNode;
  trailing?: ReactNode;
  scope: string | null;
  announce: ReactNode;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <footer className={styles.bar} aria-label={t.workspace.status} data-status-bar="package">
      <span className={styles.stat}><Icon d={["M5 21v-6", "M12 21V3", "M19 21V9"]} />{count === null ? "" : words(count)}</span>
      <i className={styles.rule} aria-hidden="true" />
      <span className={styles.stat}><Icon d={["M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z", "M22 10v6", "M6 12.5V16a6 3 0 0 0 12 0v-3.5"]} />{PROFILE}</span>
      {said === null ? null : <span className={styles.said} role="status">{said}</span>}
      {announce}
      <span className={styles.grow} />
      <span className={styles.right}>{zoom}<i className={styles.rule} aria-hidden="true" />{afterSave}{trailing}</span>
      <div className={styles.more} ref={root}>
        <button type="button" className={styles.moreButton} aria-haspopup="true" aria-expanded={open} aria-label={MORE} title={MORE} onClick={() => setOpen(!open)}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true" focusable="false"><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></svg>
        </button>
        <div className={styles.pop} hidden={!open}>
          {chip}
          {scope === null ? null : <span>{scope}</span>}
          {children}
        </div>
      </div>
    </footer>
  );
}
