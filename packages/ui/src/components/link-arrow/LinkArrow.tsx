"use client";

import { useUiLocale } from "../../i18n/context";
import { uiMessagesFor } from "../../i18n/catalogue";

import styles from "./link-arrow.module.css";

export type LinkArrowProps = {
  /** A link that leaves Ductura and opens in a new tab: ↗ plus the hidden "opens in a new tab". */
  external?: boolean;
};

/**
 * The one mark of a link (DIZ-POVEZNICE-STRELICE, Daniel 12. 12.): → after a
 * link that goes somewhere inside Ductura, ↗ after one that opens another site
 * in a new tab. Put it last inside the `<a>`, right after the text, so it never
 * wraps onto a line of its own. The arrow is decorative; an internal link's
 * name stays its text, and an external one gets "(otvara se u novoj kartici)".
 * Buttons, navigation items and tabs carry no arrow.
 */
export function LinkArrow({ external = false }: LinkArrowProps) {
  const t = uiMessagesFor(useUiLocale()).linkArrow;
  return (
    <>
      <svg className={styles.arrow} width="1em" height="1em" viewBox="0 0 16 16" fill="none" stroke="currentColor"
        strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"
        data-link-arrow={external ? "external" : "internal"}>
        {external ? <path d="M5 11 11 5M6 5h5v5" /> : <path d="M3 8h10M9 4l4 4-4 4" />}
      </svg>
      {external && <span className="visually-hidden"> {t.newTab}</span>}
    </>
  );
}
