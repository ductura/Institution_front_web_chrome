import { useState } from "react";
import { flushSync } from "react-dom";
import type { ReviewAnchor } from "./review-anchors";
import css from "./Explore.module.css";

export type AnchorView = {
  items: readonly ReviewAnchor[];
  current: () => boolean;
};

export function ReviewAnchors({ view, onPick }: { view: AnchorView; onPick: (index: number) => void }) {
  const [closed, setClosed] = useState(false);
  if (closed || !view.items.length || !view.current()) return null;
  const open = (from: HTMLButtonElement, index: number) => {
    if (!view.current()) return setClosed(true);
    const panel = from.closest("[data-explore]");
    flushSync(() => onPick(index));
    panel?.querySelector<HTMLElement>('ol[aria-labelledby="rp-around-title"] [aria-current="true"]')?.focus();
  };
  return <details className={css.more}>
    <summary>Pregled od predaje ili komentara</summary>
    <p>Odabir vodi na zadnju promjenu pripadne verzije rada. Prikazane su samo dostupne poveznice. Filtri ostaju uključeni.</p>
    {view.items.some(item => item.comment) && <p>Položaj komentara prikazan je približno prema verziji rada. Točno vrijeme komentiranja nije prikazano.</p>}
    <ul className={css.around}>
      {view.items.map(({ index, submission, comment }) => <li key={index}>
        <button type="button" onClick={e => open(e.currentTarget, index)}>
          {submission ? comment ? "Predaja i komentar" : "Predaja" : "Komentar"}, promjena {index}
        </button>
      </li>)}
    </ul>
  </details>;
}
