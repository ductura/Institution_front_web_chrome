"use client";

import { quickReviewMessages as m } from "./quick-review/messages.hr";
import css from "./QuickReview.module.css";

export function QuickReview({ start, compact = false }: { /** Beside the main button: the name and the lengths in one line. */ compact?: boolean; start: (seconds: number, from: HTMLButtonElement) => void }) {
  return <div className={compact ? css.compact : css.quick} role="group" aria-label={m.title} title={compact ? m.hint : undefined}>
    <div className={css.options}>
      <strong>{compact ? "Ukratko" : m.title}</strong>
      {!compact && <small>{m.hint}</small>}
    </div>
    <div className={css.buttons}>
      {m.durations.map(([seconds, title]) => <button type="button" key={seconds} aria-label={compact ? title : undefined}
        onClick={event => start(seconds, event.currentTarget)}>{compact ? m.duration(seconds) : title}</button>)}
    </div>
  </div>;
}

export function ReviewStatus({ seconds, count, total, onFull }: {
  seconds: number; count: number; total: number; onFull: () => void;
}) {
  return <div className={css.status}>
    <span><strong>{m.title}</strong> <span>{m.duration(seconds)}</span>
      <small>{m.selection(count, total)}</small>
    </span>
    <button type="button" onClick={onFull}>{m.full}</button>
  </div>;
}
