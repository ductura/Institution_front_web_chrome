"use client";

import { quickReviewMessages as m } from "./quick-review/messages.hr";
import css from "./QuickReview.module.css";

export function QuickReview({ start }: { start: (seconds: number, from: HTMLButtonElement) => void }) {
  return <div className={css.quick} role="group" aria-label={m.title}>
    <div className={css.options}>
      <strong>{m.title}</strong>
      <small>{m.hint}</small>
    </div>
    <div className={css.buttons}>
      {m.durations.map(([seconds, title]) => <button type="button" key={seconds}
        onClick={event => start(seconds, event.currentTarget)}>{title}</button>)}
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
