"use client";

/**
 * NAST-1: the left panel and the right panel's head of "Kako vidi nastavnik" as the student package's mentor mode lays
 * them out (workspace.js: asideTitle, "Sadržaj rada", leftRows, leftFoot; rightTabs). Only what the student may see is
 * here: no private notes and no teacher actions. Every row is a link that exists; nothing is written.
 */
import type { ReactNode } from "react";

import styles from "./TeacherViewRail.module.css";

export type RailChapter = { readonly id: string; readonly number: string; readonly title: string; readonly level: number };
export type RailRow = { readonly key: string; readonly label: string; readonly href: string };

export function TeacherViewRail({ heading, sub, chaptersLabel, chapters, emptyLabel, rows, foot, onJump, navLabel }: {
  /** The person's name or the work's title at the head of the rail. */
  heading: string;
  sub?: string;
  chaptersLabel: string;
  chapters: readonly RailChapter[];
  emptyLabel: string;
  rows: readonly RailRow[];
  foot?: RailRow;
  onJump: (id: string) => void;
  navLabel: string;
}) {
  return (
    <nav aria-label={navLabel} className={styles.rail}>
      <div className={styles.title}>
        <span className={styles.crest} aria-hidden="true">{heading.trim().charAt(0).toUpperCase()}</span>
        <span className={styles.who}><b>{heading}</b>{sub ? <small>{sub}</small> : null}</span>
      </div>
      <h2 className={styles.subhead}>{chaptersLabel}</h2>
      {chapters.length === 0 ? <p className="rail-empty">{emptyLabel}</p> : (
        <ol className={`outline ${styles.chapters}`}>
          {chapters.map((chapter) => (
            <li key={chapter.id} className="outline__item" data-level={chapter.level}>
              <button type="button" className="outline__link" onClick={() => onJump(chapter.id)}>
                <span className="outline__number">{chapter.number}.</span>{" "}{chapter.title}
              </button>
            </li>
          ))}
        </ol>
      )}
      {rows.length > 0 && (
        <ul className={styles.rows}>
          {rows.map((row) => <li key={row.key}><a href={row.href} className={styles.row}>{row.label}</a></li>)}
        </ul>
      )}
      {foot !== undefined && <div className={styles.foot}><a href={foot.href} className={styles.row}>{foot.label}</a></div>}
    </nav>
  );
}

/** The right panel's tab strip (package `.rightTabs`): one open tab, the label of what the panel shows. */
export function TeacherViewPanelHead({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.panelBody}>
      <div className={styles.tabs} role="tablist" aria-label={label}>
        <span role="tab" aria-selected="true" className={styles.tab}>{label}</span>
      </div>
      {children}
    </div>
  );
}
