"use client";

// The phone's change row under the sheet (REP-5, REPRODUKCIJA-IZGLED-2), as the prototype's: the kind of the change in its
// colour, under it the place and how far the replay is, and one arrow. It opens "Tijek pisanja" as a drawer. Shown only up to
// 900 px and never while only the text is shown.
import type { Ref } from "react";
import { displayMessages as d } from "./display.messages.hr";
import { panelMessages as pm } from "./panel.messages.hr";
import { KindIcon } from "./KindIcon";
import { kindTitle, type LookKind } from "./kinds";
import styles from "./Display.module.css";

export function MobileRow({ buttonRef, annotation, name, look, ordinal, chapter, at, peek, onPeek, onOpen }: {
  buttonRef?: Ref<HTMLButtonElement>; annotation?: string | null;
  /** What the change is called when that says more than its kind. */
  name?: string | null;
  /** The kind the list shows the change as; null before the first change. */
  look: LookKind | null; ordinal: number | null;
  /** The chapter of the paragraph, when the work has chapters; and "31 od 52". */
  chapter: string | null; at: string;
  peek?: boolean; onPeek?: () => void;
  onOpen: (from: HTMLButtonElement) => void;
}) {
  return (
    <section className={styles.mobileRow} aria-label={d.rowLabel} data-rp-mobile-row="">
      <button ref={buttonRef} type="button" className={styles.mobileChange} data-tone={look ?? undefined} onClick={(event) => onOpen(event.currentTarget)}>
        <span className={styles.mobileIcon}><KindIcon name={look ?? "work"} size={20} /></span>
        <span className={styles.mobileText}>
          <span>{look === null ? d.rowStart : annotation ?? name ?? kindTitle(look)}</span>{" "}
          <small>{look === null ? d.rowStartNote : d.rowPlace(chapter, ordinal, at)}</small>
        </span>
      </button>
      {onPeek && (
        <button type="button" className={styles.mobileAction} onClick={onPeek} aria-pressed={peek}
          aria-label={peek ? pm.afterLabel : pm.beforeLabel} title={peek ? pm.afterLabel : pm.beforeLabel}>
          <KindIcon name="compare" />
        </button>
      )}
      <button type="button" className={`${styles.mobileAction} ${styles.mobileOpen}`} aria-label={d.drawerOpen} title={d.drawerOpen} onClick={(event) => onOpen(event.currentTarget)}>
        <KindIcon name="chevron" />
      </button>
    </section>
  );
}
