import { useMemo, useState } from "react";
import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import type { SessionSpan } from "../model";
import { chapterLabel, type ChapterActions } from "./ChapterGrid";
import type { GridRow } from "./grid";
import { madeMessages as m } from "./messages.hr";
import type { sourceEvents } from "./SourceHistory";
import styles from "./SourceHistory.module.css";

type Event = Pick<ReturnType<typeof sourceEvents>[number], "number" | "index" | "added" | "citation">;
type Span = Pick<SessionSpan, "first" | "last" | "number">;
export type Readings = {
  current: () => boolean;
  events: readonly Event[];
  record: {
    end: "complete" | "stopped";
    entries: readonly ({ entry: "gap" } | { entry: "change"; change: Pick<ReplayPlayerChange, "stepsNotReceived"> })[];
  };
};

export function sessionReadings(span: Span, rows: readonly GridRow[], events: readonly Event[]) {
  const within = (n: number) => span.first <= n && n <= span.last;
  const chapters = rows.flatMap(({ chapter }) => {
    const changes = new Set(chapter.steps.filter(within));
    const first = changes.values().next().value;
    return first === undefined ? [] : [{ chapter, first, count: changes.size }];
  });
  const bySource = new Map<number, { added: Set<number>; removed: Set<number>; cited: Set<number> }>();
  for (const event of events) {
    if (!within(event.index)) continue;
    const source = bySource.get(event.number) ?? { added: new Set<number>(), removed: new Set<number>(), cited: new Set<number>() };
    source[event.citation ? "cited" : event.added ? "added" : "removed"].add(event.index);
    bySource.set(event.number, source);
  }
  const sources = [...bySource].flatMap(([number, groups]) =>
    (["added", "removed", "cited"] as const).flatMap(kind => {
      const first = groups[kind].values().next().value;
      return first === undefined ? [] : [{ number, kind, first, count: groups[kind].size }];
    }));
  return { chapters, sources };
}

export function SessionReadings({ scope, span, rows, onOpen }: Pick<ChapterActions, "onOpen"> & {
  scope: Readings; span: Span; rows: readonly GridRow[];
}) {
  const [open, setOpen] = useState(false);
  const { current, record, events } = scope;
  const available = record.end === "complete" && current();
  const checked = open && available;
  const view = useMemo(() => checked ? {
    ...sessionReadings(span, rows, events),
    gap: record.entries.some(e => e.entry === "gap"),
    report: record.entries.some(e => e.entry === "change" && e.change.stepsNotReceived),
  } : null, [checked, span, rows, events, record]);
  if (!available) return null;
  const item = (label: string, count: number, first: number, key: string) => (
    <li key={key}>
      <span>{label} ({m.changes(count)})</span>
      <button type="button" className="btn secondary" aria-label={m.openChange(label, first)}
        onClick={e => { if (current()) onOpen(e.currentTarget, first); else setOpen(false); }}>
        {m.firstInRange(first)}
      </button>
    </li>
  );
  return (
    <details className={styles.history} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary>{m.readSession(span.number)}</summary>
      {view && <>
        <p>{m.sessionRange(span.first, span.last)} {m.changes(span.last - span.first + 1)}.</p>
        {view.gap && <p>{m.rangeGap}</p>}
        {view.report && <p>{m.rangeReport}</p>}
        <p>{m.rangeOverlap}</p>
        <h3>{m.rangeChapters}</h3>
        {view.chapters.length === 0 ? <p>{m.noRangeChapters}</p> : <ol>
          {view.chapters.map(({ chapter, count, first }) => item(chapterLabel(chapter), count, first, chapter.value))}
        </ol>}
        <h3>{m.rangeSources}</h3>
        <p>{m.rangeLimits}</p>
        {view.sources.length === 0 ? <p>{m.noRangeSources}</p> : <ol>
          {view.sources.map(({ number, kind, first, count }) =>
            item(m.rangeSource(number, kind), count, first, number + kind))}
        </ol>}
      </>}
    </details>
  );
}
