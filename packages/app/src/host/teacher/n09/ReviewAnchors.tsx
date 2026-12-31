import { useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import type { ReviewAnchor } from "./review-anchors";
import { reviewBoundary, reviewText, type ReviewList } from "./review-list";
import { reviewListMessages as t } from "./review-list.messages.hr";
import css from "./Explore.module.css";

export type AnchorView = {
  items: readonly ReviewAnchor[];
  current: () => boolean;
  list?: ReviewList | undefined;
};

/** Kept for this visit of the browser tab, so a closed and reopened replay shows what was chosen. */
// Under the replay position's prefix, so that sign-out removes it with the rest of the visit.
const COMMENTS_HIDDEN = "ductura.replay.step.comment-marks-hidden";
const storedHidden = (): boolean => {
  try { return sessionStorage.getItem(COMMENTS_HIDDEN) === "1"; } catch { return false; }
};

export function ReviewAnchors({ view, onPick }: { view: AnchorView; onPick: (index: number) => void }) {
  const [closed, setClosed] = useState(false);
  const [reading, setReading] = useState<ReviewList | null>(null);
  const [hidden, setHidden] = useState(storedHidden);
  const list = view.list;
  const visible = !closed && view.items.length > 0 && view.current();
  const available = useMemo(() => visible && list && reviewBoundary(view.items, list) !== null, [visible, list, view.items]);
  const text = useMemo(() => visible && reading && reading === list ? reviewText(view.items, reading) : null,
    [visible, reading, list, view.items]);
  useEffect(() => {
    if (!reading) return;
    if (!visible || reading !== list) { setReading(null); return; }
    const hide = () => flushSync(() => setReading(null));
    window.addEventListener("pagehide", hide);
    return () => window.removeEventListener("pagehide", hide);
  }, [visible, reading, list]);
  if (!visible) return null;
  const commented = view.items.some(item => item.comment);
  // The layer takes away only the marks: a sent version stays, and no step or text changes.
  const marks = hidden ? view.items.flatMap(item => (item.submission ? [{ ...item, comment: false }] : [])) : view.items;
  const showComments = (show: boolean) => {
    setHidden(!show);
    try {
      if (show) sessionStorage.removeItem(COMMENTS_HIDDEN);
      else sessionStorage.setItem(COMMENTS_HIDDEN, "1");
    } catch { /* The choice then lasts while the list is open. */ }
  };
  const open = (from: HTMLButtonElement, index: number) => {
    if (!view.current()) return setClosed(true);
    const panel = from.closest("[data-explore]");
    flushSync(() => onPick(index));
    panel?.querySelector<HTMLElement>('ol[aria-labelledby="rp-around-title"] [aria-current="true"]')?.focus();
  };
  return <details className={css.more} onToggle={event => { if (!event.currentTarget.open) setReading(null); }}>
    <summary>Pregled od predaje ili komentara</summary>
    <p>Odabir vodi na zadnju promjenu pripadne verzije rada. Prikazane su samo dostupne poveznice. Filtri ostaju uključeni.</p>
    {commented && <label><input type="checkbox" checked={!hidden} onChange={e => showComments(e.target.checked)} /> Oznake komentara</label>}
    {commented && !hidden && <p>Položaj komentara prikazan je približno prema verziji rada. Točno vrijeme komentiranja nije prikazano.</p>}
    <ul className={css.around}>
      {marks.map(({ index, submission, comment }) => <li key={index}>
        <button type="button" onClick={e => open(e.currentTarget, index)}>
          {submission ? comment ? "Predaja i komentar" : "Predaja" : "Komentar"}, promjena {index}
        </button>
      </li>)}
    </ul>
    {list && available && <>
      <button type="button" className="btn secondary" aria-expanded={text !== null}
        onClick={() => view.current() ? setReading(text === null ? list : null) : setClosed(true)}>
        {text === null ? t.show : t.hide}
      </button>
      {text !== null && <label>{t.title}<textarea rows={9} readOnly autoComplete="off" spellCheck={false} value={text} /></label>}
    </>}
  </details>;
}
