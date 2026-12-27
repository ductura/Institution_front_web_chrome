"use client";

// The top bar of the replay window, copied from the approved prototype (`.top`): the mark and the title on the left, the tools and
// the way back on the right. The tools only call the callbacks they are given.
// No role="group" here: the first group of the window is the deck.
import { DucturaMark } from "@ductura/ui";
import type { ReactNode, Ref } from "react";

import { KindIcon } from "./KindIcon";
import { n09Messages as m } from "./messages.hr";

/** The way out: the name of the place the replay was opened from. With an address it goes there, without one it closes the window. */
export type Exit = { label: string; href?: string | undefined };

export function TopBar({ review, work, compare = false, onCompare, note, onPrevious, onSearch, onLook, onTextOnly, textOnly = false, exit = { label: m.popClose }, closeRef, onClose, title, links }: {
  review?: ReactNode;
  /** The work under the title, when the page has read it. */
  work?: string | null;
  compare?: boolean; onCompare?: () => void;
  note?: string | null;
  /** Absent while there is no earlier view to return to. */
  onPrevious?: (() => void) | undefined;
  onSearch?: () => void; onLook?: () => void; onTextOnly?: () => void; textOnly?: boolean;
  exit?: Exit; closeRef?: Ref<HTMLElement>; onClose?: () => void;
  /** A page that borrows the bar: its own title, the page's heading, and its own links in place of the tools. */
  title?: string; links?: ReactNode;
}) {
  const leave = <><KindIcon name="close" /><span>{exit.label}</span></>;
  const leaveTo = exit.href;
  // One wrapper for the first row of the window: the quick review and the note stand under the bar, and neither of them
  // coming or going draws the bar anew.
  return (
    <div className="vrh">
      <header className="top">
        <div className="brand">
          <DucturaMark />
          <span>{m.barBrand}</span>
        </div>
        <div className="naslov">
          {title === undefined ? <h2>{m.barTitle}</h2> : <h1>{title}</h1>}
          {work != null && <p data-work>{work}</p>}
        </div>
        <nav aria-label={m.barTools}>
          {links ?? <>
            {onPrevious && <button type="button" className="q" aria-label={m.barPrevious} onClick={onPrevious}>
              <KindIcon name="restore" /><span>{m.barPreviousShort}</span>
            </button>}
            <button type="button" className="q" aria-label={m.barCompareLabel} aria-pressed={compare} onClick={onCompare}>
              <KindIcon name="compare" /><span>{m.barCompare}</span>
            </button>
            <button type="button" className="q" aria-label={m.barSearch} onClick={onSearch}>
              <KindIcon name="search" /><span>{m.barSearchShort}</span>
            </button>
            <button type="button" className="q" id="sam" aria-pressed={textOnly} aria-label={m.barTextOnly} onClick={onTextOnly}>
              <KindIcon name="format" /><span>{m.barTextOnly}</span>
            </button>
            <button type="button" className="q" aria-label={m.barLook} onClick={onLook}>
              <KindIcon name="look" /><span>{m.barLook}</span>
            </button>
            {leaveTo === undefined
              ?<button ref={closeRef as Ref<HTMLButtonElement>} type="button" className="q zatvori" aria-label={exit.label} onClick={onClose}>{leave}</button>
              : <a ref={closeRef as Ref<HTMLAnchorElement>} className="q zatvori" aria-label={exit.label} href={exit.href}>{leave}</a>}
          </>}
        </nav>
      </header>
      {review}
      {note && <p className="napomena" role="note">{note}</p>}
    </div>
  );
}