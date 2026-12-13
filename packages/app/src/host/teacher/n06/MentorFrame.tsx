"use client";

/**
 * NAST-1: the teacher's live view laid out as the student package's mentor mode (workspace.js): header with the way back,
 * the title and the views "Pregled | Usporedba | Reprodukcija", a left panel with the structure of the work and the other
 * views, the text in the middle and the cards in the right panel. The unchanged EditorShell is the frame; every card and
 * link of the old page is still here (the page passes them in), only their place changed. Nothing here writes.
 */
import { useEffect, useLayoutEffect, type ReactNode } from "react";

import EditorShell from "@/components/editor/layout/EditorShell";
import { editorPanelLayoutsHr } from "@/lib/i18n/messages.hr";
import { followEditorScale } from "../../editor/shell/editor-scale";
import { adoptStyle } from "../../editor/shell/adopted-style";
import { DEFAULT_VIEW, markEditorLook, shellCss } from "../../editor/shell/shell-model";
import prototype from "../../editor/shell/Prototip.module.css";
import "../../editor/shell/prototype-look.css";
import type { Link } from "./model";
import { workFrameMessages as text } from "./messages.hr";
import styles from "./mentor.module.css";

/** The package look (`prototype-look.css`) for a page that has no ShellView: the same marks the student's shell sets. */
function useMentorLook(): void {
  const css = shellCss(DEFAULT_VIEW);
  useLayoutEffect(() => adoptStyle(css).remove, [css]);
  useEffect(() => {
    const clearEditorLook = markEditorLook(document.documentElement);
    const stopScale = followEditorScale();
    const shellClass = prototype.proto;
    if (shellClass) document.body.classList.add(shellClass);
    return () => {
      if (shellClass) document.body.classList.remove(shellClass);
      stopScale();
      clearEditorLook();
    };
  }, []);
}

export default function MentorFrame({ backHref, backLabel, title, stamp, stampTone, views, rows, outline, head, banners, process, sheet, cards, below, status, dialog }: {
  backHref: string; backLabel: string; title: string; stamp: string; stampTone: "live" | "ok";
  /** The header's views: "Pregled" (this one) first, then the comparison and the replay when the work has them. */
  views: readonly { link: Link; href: string }[];
  /** The other views, as rows of the left panel. */
  rows: readonly { link: Link; href: string }[];
  outline: ReactNode; head: ReactNode; banners: ReactNode; process: ReactNode; sheet: ReactNode;
  cards: ReactNode; below: ReactNode; status: ReactNode; dialog: ReactNode;
}) {
  useMentorLook();
  return (
    <div className={styles.bleed}>
    <EditorShell railLabel={text.outline} panelLabel={text.panelLabel} closeLabel={editorPanelLayoutsHr.close}
      header={
        <div className={styles.header}>
          <a className={styles.back} href={backHref}>{backLabel}</a>
          <div className={styles.titleBlock}>
            <h1>{title}</h1>
            <p className={styles.stamp} data-s={stampTone}>{stamp}</p>
          </div>
          <nav className={styles.views} aria-label={text.linksLabel}>
            <span className={styles.view} aria-current="page">{text.viewReview}</span>
            {views.map(({ link, href }) => <a key={link.key} className={styles.view} href={href}>{link.label}</a>)}
          </nav>
        </div>
      }
      rail={
        <div className={styles.rail}>
          {outline}
          {rows.length > 0 && (
            <ul className={styles.rows}>
              {rows.map(({ link, href }) => <li key={link.key}><a href={href}>{link.label}</a></li>)}
            </ul>
          )}
        </div>
      }
      panel={
        <div className={styles.panelBody}>
          <div className={styles.cards} data-work-aside>{cards}</div>
          {below !== null && <div className={styles.cards} data-work-below>{below}</div>}
        </div>
      }
      status={status}>
      <div className={styles.page}>
        <section className={`panel ${styles.head}`}>{head}</section>
        {banners}
        {process}
        {sheet}
      </div>
      {dialog}
    </EditorShell>
    </div>
  );
}
