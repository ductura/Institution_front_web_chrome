"use client";

// The top bar of the replay window, copied from the approved prototype (`.top`): the mark and the title on the left, the tools and
// the close button on the right. The tools only call the callbacks they are given.
// No role="group" here: the first group of the window is the deck.
import type { ReactNode, Ref } from "react";

import { KindIcon } from "./KindIcon";
import { n09Messages as m } from "./messages.hr";

const svg = { viewBox: "0 0 24 24", "aria-hidden": true, focusable: false } as const;

export function TopBar({ review, work, compare, onCompare, note, onSearch, onLook, onHelp, onTextOnly, textOnly = false, theme, closeRef, onClose }: {
  review?: ReactNode;
  /** The work under the title, when the page has read it. */
  work?: string | null;
  compare?: boolean; onCompare?: () => void;
  note?: string | null;
  onSearch?: () => void; onLook?: () => void; onHelp?: () => void; onTextOnly?: () => void; textOnly?: boolean;
  /** A switch of the sheet theme; the replay window keeps it in its settings and gives none. */
  theme?: ReactNode; closeRef: Ref<HTMLButtonElement>; onClose: () => void;
}) {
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
          {onCompare && <button type="button" className="q" aria-label="Usporedi verzije" title="Usporedi verzije"
            aria-pressed={compare} onClick={onCompare}>
            <KindIcon name="compare" />
            <span>Usporedi</span>
          </button>}
          <button type="button" className="q" aria-label={m.barSearch} title={m.barSearch} onClick={onSearch}>
            <svg {...svg}><path d="m21 21-4.34-4.34" /><circle cx="11" cy="11" r="8" /></svg>
            <span>Pretraži</span>
          </button>
          <button type="button" className="q" id="sam" aria-pressed={textOnly} aria-label={m.barTextOnly} title={m.barTextOnly} onClick={onTextOnly}>
            <KindIcon name="format" />
            <span>{m.barTextOnly}</span>
          </button>
          <button type="button" className="q" aria-label={m.barLook} title={m.barLook} aria-haspopup="dialog" onClick={onLook}>
            <KindIcon name="look" />
            <span>{m.barLook}</span>
          </button>
          <button type="button" className="q pomoc" aria-label={m.barHelp} title={m.barHelp} onClick={onHelp}>
            <svg {...svg}><circle cx="12" cy="12" r="10" /><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01" /></svg>
          </button>
          {theme}
          <button ref={closeRef} type="button" className="q zatvori" onClick={onClose} aria-label={m.popClose} title={m.popClose}>
            <KindIcon name="close" />
            <span>{m.popClose}</span>
          </button>
        </nav>
      </header>
      {review}
      {note && <p className="napomena" role="note">{note}</p>}
    </div>
  );
}
