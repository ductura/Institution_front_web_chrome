"use client";

import { quickReviewMessages as m } from "./quick-review/messages.hr";
import css from "./QuickReview.module.css";

export function QuickReview({ start, compact = false }: { /** Beside the main button: the name and the lengths in one line. */ compact?: boolean; start: (seconds: number, from: HTMLButtonElement) => void }) {
  const durations = compact ? m.compactSeconds.map(seconds => [seconds, m.duration(seconds)] as const) : m.durations;
  return <div className={compact ? css.compact : css.quick} role="group" aria-label={m.title} title={compact ? m.hint : undefined}>
    <div className={css.options}>
      <strong>{compact ? m.compactTitle : m.title}</strong>
      {!compact && <small>{m.hint}</small>}
    </div>
    <div className={css.buttons}>
      {durations.map(([seconds, title]) => <button type="button" key={seconds}
        onClick={event => start(seconds, event.currentTarget)}>{title}</button>)}
    </div>
  </div>;
}

export function ReviewStatus({ seconds, count, total, caption, onFull }: {
  seconds: number; count: number; total: number; caption?: string | undefined; onFull: () => void;
}) {
  return <div className={css.status}>
    {caption ? <span data-review-caption="" aria-hidden="true">{caption}</span> : <span><strong>{m.title}</strong> <span>{m.duration(seconds)}</span>
      <small>{m.selection(count, total)}</small>
    </span>}
    <button type="button" onClick={onFull}>{m.full}</button>
  </div>;
}
