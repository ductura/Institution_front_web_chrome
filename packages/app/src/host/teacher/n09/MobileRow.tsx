"use client";

// The phone's change row under the sheet (REP-5), as the prototype's: the kind of the change, the paragraph and a short piece of
// the text before it; it opens "Tijek pisanja" as a drawer. Shown only up to 900 px and never while only the text is shown.
import type { Ref } from "react";
import { displayMessages as d } from "./display.messages.hr";
import { shorten, type ChangeKind } from "./display";
import { panelMessages as pm } from "./panel.messages.hr";
import { PanelIcon } from "./panel-icons";
import styles from "./Display.module.css";

const ICON: Record<ChangeKind, string> = {
  replace: "M4 8h13l-3-3M20 16H7l3 3",
  insert: "M12 5v14M5 12h14",
  paste: "M9 4h6v3H9zM6 6h12v14H6z",
  remove: "M5 12h14",
};
const START_ICON = "M7 3h7l4 4v14H7zM14 3v5h5";

export function MobileRow({ buttonRef, annotation, kind, ordinal, before, peek, onPeek, onOpen }: {
  buttonRef?: Ref<HTMLButtonElement>; annotation?: string | null;
  /** Null before the first change. */
  kind: ChangeKind | null; ordinal: number | null;
  /** What the change took out, or what it put in when it took nothing out. */
  peek?: boolean; onPeek?: () => void;
  before: string; onOpen: (from: HTMLButtonElement) => void;
}) {
  const note = kind === null ? d.rowStartNote : shorten(before, 36);
  return (
    <section className={styles.mobileRow} aria-label={d.rowLabel} data-rp-mobile-row="">
      <button ref={buttonRef} type="button" className={styles.mobileChange} onClick={(event) => onOpen(event.currentTarget)}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <path d={kind === null ? START_ICON : ICON[kind]} />
        </svg>
        <span className={styles.mobileText}>
          <span>{annotation ?? (kind === null ? d.rowStart : d.rowParagraph(d.kind[kind], ordinal))}</span>
          {note !== "" && <small>{note}</small>}
        </span>
      </button>
      {onPeek && (
        <button type="button" className={styles.mobileAction} onClick={onPeek} aria-pressed={peek}
          aria-label={peek ? pm.afterLabel : pm.beforeLabel} title={peek ? pm.afterLabel : pm.beforeLabel}>
          <PanelIcon name="compare" />
        </button>
      )}
      <button type="button" className={styles.mobileAction} aria-label={d.drawerOpen} title={d.drawerOpen} onClick={(event) => onOpen(event.currentTarget)}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <path d="M4 5h1M4 12h1M4 19h1M10 5h10M10 12h10M10 19h10" />
        </svg>
      </button>
    </section>
  );
}
