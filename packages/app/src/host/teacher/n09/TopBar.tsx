"use client";

// The top bar of the replay window, copied from the approved prototype (`.top`): the mark and the title on the left, the tools and
// the way back on the right. The tools only call the callbacks they are given.
// No role="group" here: the first group of the window is the deck.
import type { ReactNode, Ref } from "react";

import { KindIcon } from "./KindIcon";
import { n09Messages as m } from "./messages.hr";

/** The way out: the name of the place the replay was opened from. With an address it goes there, without one it closes the window. */
export type Exit = { label: string; href?: string | undefined };

export function TopBar({ review, work, compare = false, onCompare, note, onSearch, onLook, onTextOnly, textOnly = false, exit = { label: m.popClose }, closeRef, onClose }: {
  review?: ReactNode;
  /** The work under the title, when the page has read it. */
  work?: string | null;
  compare?: boolean; onCompare?: () => void;
  note?: string | null;
  onSearch?: () => void; onLook?: () => void; onTextOnly?: () => void; textOnly?: boolean;
  exit?: Exit; closeRef: Ref<HTMLElement>; onClose: () => void;
}) {
  const leave = <><KindIcon name="close" /><span>{exit.label}</span></>;
  const leaveTo = exit.href;
  // One wrapper for the first row of the window: the quick review and the note stand under the bar, and neither of them
  // coming or going draws the bar anew.
  return (
    <div className="vrh">
      <header className="top">
        <div className="brand">
          <svg viewBox="0 0 52 46" aria-hidden="true" focusable="false">
            <path fill="#f3d9a1" d="M1 4C13 6 24 11 32 19L38 15Q42 11 46 14L52 15L46 17Q44 21 38 24L28 30L8 45L17 29L4 33L22 22Z" />
            <path fill="#cdab69" d="M1 4L32 19L22 22Z M22 22L39 19L17 29L4 33Z" />
            <path fill="#ac8647" d="M17 29L27 27L8 45Z" />
            <path fill="#e1be7a" d="M21 13L15 0Q31 10 34 17L32 18Z" />
          </svg>
          <span>{m.barBrand}</span>
        </div>
        <div className="naslov">
          <h2>{m.barTitle}</h2>
          {work != null && <p data-work>{work}</p>}
        </div>
        <nav aria-label={m.barTools}>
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
        </nav>
      </header>
      {review}
      {note && <p className="napomena" role="note">{note}</p>}
    </div>
  );
}