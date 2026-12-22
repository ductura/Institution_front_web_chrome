"use client";

// The phone's change row (REP-5), copied from the approved prototype (`.mob`): the kind of the change in its colour, under it
// the place and how far the replay is, and one arrow. It opens "Tijek pisanja" as a drawer. Shown only up to 900 px.
// The prototype's row is one button; here the peek at the text before the change stands in it too, so the row holds three.
import type { Ref } from "react";
import { displayMessages as d } from "./display.messages.hr";
import { panelMessages as pm } from "./panel.messages.hr";
import { KindIcon } from "./KindIcon";
import { kindClass, kindTitle, type LookKind } from "./kinds";

export function MobileRow({ buttonRef, annotation, look, ordinal, chapter, at, peek, onPeek, open = false, onOpen }: {
  buttonRef?: Ref<HTMLButtonElement>; annotation?: string | null;
  /** The kind the list shows the change as; null before the first change. */
  look: LookKind | null; ordinal: number | null;
  /** The chapter of the paragraph, when the work has chapters; and "31 od 52". */
  chapter: string | null; at: string;
  peek?: boolean; onPeek?: () => void;
  open?: boolean;
  onOpen: (from: HTMLButtonElement) => void;
}) {
  const kind = look === null ? undefined : kindClass(look);
  return (
    <section className="mob" aria-label={d.rowLabel} data-rp-mobile-row="">
      <button ref={buttonRef} type="button" className="sto" aria-expanded={open} aria-controls="tijek" onClick={(event) => onOpen(event.currentTarget)}>
        <span className={kind === undefined ? "ik" : `ik ${kind}`}><KindIcon name={look ?? "work"} /></span>
        <span>
          <b className={kind}>{look === null ? d.rowStart : annotation ?? kindTitle(look)}</b>{" "}
          <small>{look === null ? d.rowStartNote : d.rowPlace(chapter, ordinal, at)}</small>
        </span>
      </button>
      {onPeek && (
        <button type="button" className="q" onClick={onPeek} aria-pressed={peek}
          aria-label={peek ? pm.afterLabel : pm.beforeLabel} title={peek ? pm.afterLabel : pm.beforeLabel}>
          <KindIcon name="compare" />
        </button>
      )}
      <button type="button" className="q" aria-label={d.drawerOpen} title={d.drawerOpen} onClick={(event) => onOpen(event.currentTarget)}>
        <KindIcon name="chevron" />
      </button>
    </section>
  );
}
