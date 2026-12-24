import type { ReactNode } from "react";

import styles from "./PageFrame.module.css";

export type PageFrameProps = {
  /** The page's one h1, centred like the home's hero (Daniel 4. 12.: "Naslov u sredini svugdje"). */
  title: ReactNode;
  /** A small label above the title naming the page ("Privatnost"), when the title itself is a line of prose. */
  eyebrow?: ReactNode;
  /** One muted line under the title. */
  lede?: ReactNode;
  /** The way back, above the title on the left ("Natrag na zadatke"). */
  back?: { href: string; label: string };
  /** Where the title sits: centred like the home (default), or at the start where a list reads better from the left (Daniel 11. 12.). */
  align?: "center" | "start";
  children?: ReactNode;
};

/**
 * The student page frame (wave 1 of the unification): one 832 px column, the title in the home's
 * 30 px display face centred, an optional lede and back link, then the page's own content.
 */
export function PageFrame({ title, eyebrow, lede, back, align = "center", children }: PageFrameProps) {
  return (
    <div className={styles.frame}>
      {back ? (
        <p className={styles.back} data-page-back="">
          <a href={back.href}><span aria-hidden="true">← </span>{back.label}</a>
        </p>
      ) : null}
      <header className={styles.head} data-align={align === "start" ? "start" : undefined}>
        {eyebrow ? <p className={styles.eyebrow}>{eyebrow}</p> : null}
        <h1 className={styles.title}>{title}</h1>
        {lede ? <p className={styles.lede}>{lede}</p> : null}
      </header>
      {children}
    </div>
  );
}
