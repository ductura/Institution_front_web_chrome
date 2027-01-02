import { useCallback, useMemo } from "react";

import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { replayRichBlock } from "@/components/replay/replay-view";
import type { DocumentNodeV3 } from "@/domain/document";
import { chartDrawing } from "../../editor/table/table-chart-kinds";
import type { ChartKind } from "../../editor/table/table-chart";
import { BlobPicture } from "../../shared/blob-picture/BlobPicture";
import { cellChartMessages as m } from "./chart-event.messages.hr";
import { firstReport, reportsOf } from "./narrowing";
import styles from "./Panel.module.css";

type Nodes = readonly DocumentNodeV3[];
type Rows = readonly (readonly string[])[];
export type CellChange = {
  row: number; column: number; before: string; after: string;
  /** R-11: the charts the work draws from this table, with the table as it was before and after the step. */
  charts?: { kinds: readonly ChartKind[]; header: boolean; before: Rows; after: Rows };
};

type Step = Pick<ReplayPlayerChange, "index" | "sequence" | "segment" | "stepsNotReceived">;

// A discontinuity can precede a multi-step event whose last step replaces the table.
export function cellBreaks(changes: readonly Step[], gaps: readonly { beforeIndex: number }[]) {
  if (!gaps.length) return reportsOf(changes);
  const starts = new Set(gaps.map(gap => gap.beforeIndex));
  return reportsOf(changes.map(step => starts.has(step.index) ? { ...step, stepsNotReceived: true as const } : step));
}

// A position in two checked snapshots, never a claim of persistent cell identity.
export function cellChange(change: ReplayPlayerChange, before: Nodes | null, after: Nodes | null, breaks: ReturnType<typeof cellBreaks>): CellChange | null {
  if (!before || !after || before === after || change.stepsNotReceived
    || change.blockIds.length !== 1 || before.length !== after.length) return null;
  const id = change.blockIds[0];
  const index = before.findIndex(node => node.id === id);
  if (!id || index < 0 || before.some((node, at) => node.id !== after[at]?.id || (at !== index && node.id === id))) return null;
  const first = replayRichBlock(before[index]!);
  const last = replayRichBlock(after[index]!);
  if (first?.type !== "table" || last?.type !== "table" || first.merges?.length || last.merges?.length
    || first.rows.length !== last.rows.length || first.header !== last.header) return null;
  if (firstReport(breaks, change.index - 1, change.index) !== undefined) return null;
  const width = first.rows[0]?.length;
  if (!width) return null;
  let found: CellChange | null = null;
  for (const [r, row] of first.rows.entries()) {
    const next = last.rows[r];
    if (!next || row.length !== width || next.length !== width) return null;
    for (const [c, value] of row.entries()) {
      if (value === next[c]) continue;
      if (found || typeof value !== "string" || typeof next[c] !== "string") return null;
      found = { row: r + 1, column: c + 1, before: value, after: next[c] };
    }
  }
  if (!found) return null;
  const kinds = [...new Set(after.flatMap(node => {
    const block = replayRichBlock(node);
    return block?.type === "image" && block.chartSource?.tableId === id ? [block.chartSource.kind] : [];
  }))];
  return kinds.length === 0 ? found : { ...found, charts: { kinds, header: first.header === true, before: first.rows as Rows, after: last.rows as Rows } };
}

/** Drawn here from the recorded table; the picture in the work is the student's own and is never redrawn by the step. */
function CellChart({ rows, header, kind }: { rows: Rows; header: boolean; kind: ChartKind }) {
  const chart = useMemo(() => chartDrawing(rows, header, kind), [rows, header, kind]);
  const read = useCallback(async () => "error" in chart ? null : chart.png(document), [chart]);
  if ("error" in chart) return <p>{chart.error}</p>;
  return <>
    <BlobPicture read={read} alt={chart.description} className={styles.cellChart} loading={m.loading} none={m.none} />
    <p>{chart.description}{chart.note !== undefined && <> {chart.note}</>}</p>
  </>;
}

export function CellDetails({ change }: { change: CellChange }) {
  const value = (text: string) => text === "" ? <em>Prazna ćelija</em> : <code>{text}</code>;
  return <details className={styles.formulaChange}>
    <summary>Tablica, redak {change.row}, stupac {change.column}</summary>
    <dl>
      <dt>Prije promjene</dt><dd>{value(change.before)}</dd>
      <dt>Poslije promjene</dt><dd>{value(change.after)}</dd>
    </dl>
    {change.charts?.kinds.map(kind => <section key={kind} data-cell-chart={kind}>
      <p>{m.title}</p>
      <dl>
        <dt>Prije promjene</dt><dd><CellChart rows={change.charts!.before} header={change.charts!.header} kind={kind} /></dd>
        <dt>Poslije promjene</dt><dd><CellChart rows={change.charts!.after} header={change.charts!.header} kind={kind} /></dd>
      </dl>
      <p>{m.note}</p>
    </section>)}
  </details>;
}
