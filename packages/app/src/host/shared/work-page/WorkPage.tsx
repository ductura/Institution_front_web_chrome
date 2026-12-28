"use client";

import { createContext, useContext } from "react";
import type { ReactNode } from "react";

import styles from "./work-page.module.css";

export { styles as workPageStyles };

/**
 * The frame of the prototype's work pages (`.sb-wrap`, `.sb-bar`, `.sb-page`): a sticky bar with the way back and
 * the page below it. N-07, N-09, N-10 and N-11 share it; the markup follows Ductura_nastavnik.html `page()`.
 */
export function WorkPage({ back, backLabel, crumb, two = false, wide = false, full = false, children }: {
  back: string; backLabel: string; crumb?: ReactNode; two?: boolean; wide?: boolean; full?: boolean; children: ReactNode;
}) {
  return (
    <div className={styles.wrap}>
      <header className={full ? `${styles.bar} ${styles.card}` : styles.bar}>
        <a className="btn ghost" href={back}>{backLabel}</a>
        {crumb !== undefined && <p className={styles.crumb}>{crumb}</p>}
      </header>
      <div className={`${styles.page}${two ? ` ${styles.two}` : ""}${wide ? ` ${styles.wide}` : ""}${full ? ` ${styles.full}` : ""}`}>{children}</div>
    </div>
  );
}

/** A page without cards: its panels, those of the parts it mounts too, take no glass and no side padding. */
export const PlainPanels = createContext(false);

/** The prototype's `panel()`: a `.panel.sb-panel` with the `.sb-top` heading row (title and optional tag) and `.sb-body`. */
export function WorkPanel({ id, title, tag, level = 1, busy = false, children }: {
  id: string; title: ReactNode; tag?: ReactNode; level?: 1 | 2; busy?: boolean; children: ReactNode;
}) {
  const Heading = level === 1 ? "h1" : "h2";
  const plain = useContext(PlainPanels);
  return (
    <section className={plain ? `${styles.panel} ${styles.plain}` : `panel ${styles.panel}`} aria-labelledby={id} aria-busy={busy || undefined}>
      <div className={styles.top}>
        <Heading id={id}>{title}</Heading>
        {tag !== undefined && tag !== null && <span className="tag">{tag}</span>}
      </div>
      <div className={styles.body}>{children}</div>
    </section>
  );
}

/** `.sb-kv`: label left, value right in the mono face. */
export function Kv({ label, children }: { label: ReactNode; children: ReactNode }) {
  return <div className={styles.kv}><span>{label}</span><b>{children}</b></div>;
}

/** `.sb-state`: a titled block with a rule above it. */
export function StateBlock({ title, children }: { title: ReactNode; children: ReactNode }) {
  return <div className={styles.state}><span className={styles.heading}>{title}</span>{children}</div>;
}
