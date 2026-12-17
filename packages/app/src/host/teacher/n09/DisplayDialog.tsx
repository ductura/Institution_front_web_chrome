"use client";

// The small dialog of the replay window (REP-5): a veil and a card with a title and a close button, used by "Aa" and by
// "Prati promjene". The window keeps the focus in it (the `data-rp-dialog` mark) and closes it with Escape.
import { useEffect, useRef, type ReactNode } from "react";

import { displayMessages as d } from "./display.messages.hr";
import styles from "./Display.module.css";

export function DisplayDialog({ id, title, onClose, children }: { id: string; title: string; onClose: () => void; children: ReactNode }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  // The dialog takes the focus when it opens, so the keyboard is not left behind the veil.
  useEffect(() => { closeRef.current?.focus(); }, []);
  return (
    <div className={styles.veil} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section id={id} data-rp-dialog="" role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} className={styles.card}>
        <div className={styles.cardHead}>
          <h2 id={`${id}-title`} className={styles.cardTitle}>{title}</h2>
          <button ref={closeRef} type="button" className={styles.cardClose} onClick={onClose}>{d.dialogClose}</button>
        </div>
        {children}
      </section>
    </div>
  );
}
