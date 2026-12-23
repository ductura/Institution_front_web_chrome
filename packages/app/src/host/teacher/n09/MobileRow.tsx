"use client";

// The phone's change row (REP-5), copied from the approved prototype (`.mob`): one button with the kind of the change in its
// colour, under it the place and how far the replay is, and an arrow. It opens "Tijek pisanja" as a drawer. Only up to 900 px.
import type { Ref } from "react";
import { displayMessages as d } from "./display.messages.hr";
import { KindIcon } from "./KindIcon";
import { kindClass, kindTitle, type LookKind } from "./kinds";

export function MobileRow({ buttonRef, annotation, look, ordinal, chapter, at, open = false, onOpen }: {
  buttonRef?: Ref<HTMLButtonElement>; annotation?: string | null;
  /** The kind the list shows the change as; null before the first change. */
  look: LookKind | null; ordinal: number | null;
  /** The chapter of the paragraph, when the work has chapters; and "31 od 52". */
  chapter: string | null; at: string;
  open?: boolean; onOpen: () => void;
}) {
  const kind = look === null ? undefined : kindClass(look);
  return (
    <button ref={buttonRef} type="button" className="mob" data-rp-mobile-row="" aria-expanded={open} aria-controls="tijek" onClick={onOpen}>
      <span className={kind === undefined ? "ik" : `ik ${kind}`}><KindIcon name={look ?? "work"} /></span>
      <span>
        <b className={kind}>{look === null ? d.rowStart : annotation ?? kindTitle(look)}</b>{" "}
        <small>{look === null ? d.rowStartNote : d.rowPlace(chapter, ordinal, at)}</small>
      </span>
      <KindIcon name="chevron" />
    </button>
  );
}