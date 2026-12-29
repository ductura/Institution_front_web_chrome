import { useMemo, useState } from "react";

import { changedParts } from "./changed-parts";
import type { Histories } from "./video";
import { eventMessages as e } from "./event.messages.hr";
import { momentMessages as m } from "./moment.messages.hr";
import { recordGaps } from "./moment-window";
import { reportsOf } from "./narrowing";
import { excerpt, groupIndexAt, type ChangeGroup } from "./panel-model";
import { textMessages as t } from "./text.messages.hr";
import css from "./Explore.module.css";

type Props = {
  changes: Parameters<typeof reportsOf>[0];
  gaps: Parameters<typeof recordGaps>[0];
  groups: readonly ChangeGroup[];
  histories: Histories;
  onOpen: (button: HTMLElement, step: number) => void;
};

const batch = 30;

// Use the visible groups only for membership. Their aggregate text can include a
// neighbour, whereas a single hit or an active layer can name just one change.
function rowsOf({ changes, groups, histories, gaps }: Omit<Props, "onOpen">) {
  const breaks = recordGaps(gaps);
  const reports = reportsOf(changes);
  const parts = new Map<number, { label?: string; removed: string; inserted: string }[]>();
  for (const history of histories.values()) for (const entry of history) {
    if (entry.entry !== "change" || groupIndexAt(groups, entry.index) < 0) continue;
    const items = parts.get(entry.index) ?? [];
    if (entry.removed || entry.inserted) items.push({ removed: entry.removed, inserted: entry.inserted });
    for (const part of changedParts(entry)) items.push(part);
    if (items.length) parts.set(entry.index, items);
  }
  let gap = 0, report = 0;
  const rows = changes.flatMap(({ index }) => {
    const items = parts.get(index);
    if (!items) return [];
    const interruptions = [];
    while (gap < breaks.length && breaks[gap]! < index) interruptions.push(breaks[gap++]!);
    const warnings = [];
    while (report < reports.length && reports[report]!.before <= index) {
      const current = reports[report]!;
      warnings.push(current.before);
      if (current.last > index) break;
      report++;
    }
    return [{ index, items, interruptions, warnings }];
  });
  const last = rows.at(-1)?.index ?? 0;
  return { rows, trailingGaps: breaks.slice(gap), trailingReports: reports.slice(report).filter(r => r.before > last) };
}

function List({ changes, groups, histories, gaps, onOpen }: Props) {
  const { rows, trailingGaps, trailingReports } = useMemo(() => rowsOf({ changes, groups, histories, gaps }), [changes, groups, histories, gaps]);
  const [offset, setOffset] = useState(0);
  const start = offset < rows.length ? offset : 0;
  const end = Math.min(start + batch, rows.length);
  const endNotes = <>
    {trailingGaps.map(after => <p key={after}>{m.gap(after)}</p>)}
    {trailingReports.length > 0 && <p>{m.reported(trailingReports.map(r => r.before))}</p>}
  </>;
  if (!rows.length) return <><p>{t.empty}</p>{endNotes}</>;
  return <>
    <p>{t.scope}</p>
    <ol key={start} className={css.around} aria-label={t.title}>
      {rows.slice(start, end).map(({ index, items, interruptions, warnings }) => <li key={index}>
        {interruptions.map(after => <p key={after}>{m.gap(after)}</p>)}
        {warnings.length > 0 && <p>{m.reported(warnings)}</p>}
        <button type="button" onClick={event => onOpen(event.currentTarget, index)}>
          <strong>{t.open(index)}</strong>
          {items.slice(0, 3).map((text, i) => <span key={i}>
            {text.label && <span>{text.label}</span>}
            {text.removed && <span>{e.removed} <q>{excerpt(text.removed, 100) || t.space}</q></span>}
            {text.inserted && <span>{e.added} <q>{excerpt(text.inserted, 100) || t.space}</q></span>}
          </span>)}
          {items.length > 3 && <span>{t.more}</span>}
        </button>
      </li>)}
    </ol>
    {end === rows.length && endNotes}
    {rows.length > batch && <div className={css.pages}>
      <button type="button" aria-disabled={!start} onClick={() => start && setOffset(start - batch)}>{t.previous}</button>
      <span role="status">{start + 1}–{end} / {rows.length}</span>
      <button type="button" aria-disabled={end === rows.length} onClick={() => end < rows.length && setOffset(end)}>{t.next}</button>
    </div>}
  </>;
}

export function TextChanges(props: Props) {
  const [open, setOpen] = useState(false);
  return <details className={css.more} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{t.title}</summary>
    {open && <List {...props} />}
  </details>;
}
