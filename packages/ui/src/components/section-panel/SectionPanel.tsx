import { useId, type ReactNode } from "react";

import styles from "./SectionPanel.module.css";

export type SectionPanelProps = {
  /** The section's heading (an h2, in the serif). */
  title: string;
  children: ReactNode;
};

/**
 * A page section as a glass panel (8A + 1A): the panel's glass, a Newsreader h2, and the density's
 * gap between blocks (`--dens-gap`, 24 px airy). What sits inside is glass too (a `Card` already
 * is), so nothing in here forces paper.
 */
export function SectionPanel({ title, children }: SectionPanelProps) {
  const id = useId();
  return (
    <section className={styles.panel} aria-labelledby={id}>
      <h2 id={id} className={styles.title}>{title}</h2>
      <div className={styles.body}>{children}</div>
    </section>
  );
}
