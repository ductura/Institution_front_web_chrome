"use client";

import { memo, useRef, useState, type PointerEvent } from "react";
import { Button, Dialog } from "@ductura/ui";
import { coveredCells, type TableState } from "../../../../../../src/components/editor/rich/table-image/table-ops";
import { tableHr as t } from "./messages.hr";
import styles from "./ColumnPreview.module.css";

/** Integer units per column. A resize only borrows from the adjacent column. */
export function resized(widths: readonly number[], index: number, delta: number): readonly number[] {
  const a = widths[index], b = widths[index + 1];
  if (a === undefined || b === undefined || !Number.isFinite(delta)) return widths;
  const change = Math.min(b - 50, Math.max(50 - a, Math.round(delta)));
  if (!change) return widths;
  const next = widths.slice();
  next[index] = a + change;
  next[index + 1] = b - change;
  return next;
}

const Cells = memo(function Cells({ table }: { table: TableState }) {
  const hidden = coveredCells(table);
  const merges = new Map(table.merges?.map((cell) => [cell.row + "," + cell.column, cell]));
  const fills = new Map(table.cellFills?.map((cell) => [cell.row + "," + cell.column, cell.color]));
  return <tbody>{table.rows.map((row, r) => <tr key={r}>{row.map((value, c) => {
    const key = r + "," + c;
    if (hidden.has(key)) return null;
    const span = merges.get(key);
    const Cell = r === 0 && table.header ? "th" : "td";
    return <Cell key={c} colSpan={span?.columnSpan} rowSpan={span?.rowSpan}
      style={{ backgroundColor: fills.get(key) ?? (Cell === "th" ? table.headerFill : undefined) }}>{value}</Cell>;
  })}</tr>)}</tbody>;
});

type Drag = { id: number; index: number; x: number; full: number; start: readonly number[] };

function Preview({ table, close }: { table: TableState; close: () => void }) {
  const count = table.rows[0]!.length;
  const [widths, setWidths] = useState<readonly number[]>(() => Array<number>(count).fill(100));
  const drag = useRef<Drag | null>(null);
  const total = 100 * count;
  function end(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    if (e.type !== "pointerup" || d.full !== e.currentTarget.parentElement?.getBoundingClientRect().width) setWidths(d.start);
  }
  let edge = 0;
  return <Dialog open sheet wide title={t.previewTitle} onClose={close} actions={<>
    <Button tone="quiet" onClick={() => setWidths(Array<number>(count).fill(100))}>{t.equal}</Button>
    <Button onClick={close}>{t.previewClose}</Button>
  </>}>
    <p className={styles.hint}>{t.previewHint}</p>
    <div className={styles.viewport}>
      <div className={styles.ruler} style={{ minWidth: count * 88 }}>
        {widths.slice(0, -1).map((w, index) => {
          edge += w;
          const maximum = w + widths[index + 1]! - 50;
          return <button type="button" key={index} role="slider" aria-label={t.columnSize(index + 1)}
            aria-valuemin={50} aria-valuemax={maximum} aria-valuenow={w} aria-valuetext={t.share(w / count)}
            style={{ left: edge / total * 100 + "%" }}
            onPointerDown={(e) => {
              if (drag.current || e.button !== 0) return;
              const full = e.currentTarget.parentElement!.getBoundingClientRect().width;
              if (!full) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = { id: e.pointerId, index, x: e.clientX, full, start: widths };
            }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (d && d.id === e.pointerId) setWidths(resized(d.start, d.index, (e.clientX - d.x) * total / d.full));
            }}
            onPointerCancel={end} onPointerUp={end} onLostPointerCapture={end}
            onKeyDown={(e) => {
              if (drag.current) return;
              const step = e.shiftKey ? 10 : 1;
              const change = e.key === "ArrowRight" || e.key === "ArrowUp" ? step
                : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -step
                : e.key === "Home" ? 50 - w : e.key === "End" ? maximum - w : null;
              if (change !== null) { e.preventDefault(); setWidths(resized(widths, index, change)); }
            }}>↔</button>;
        })}
        <table aria-label={t.previewTitle}>
          <colgroup>{widths.map((w, i) => <col key={i} style={{ width: w / count + "%" }} />)}</colgroup>
          <Cells table={table} />
        </table>
      </div>
    </div>
  </Dialog>;
}

/** v4 and v5 have no column-width field. Keep the experiment in the dialog. */
export function ColumnPreview({ table }: { table: TableState }) {
  const [snapshot, setSnapshot] = useState<TableState | null>(null);
  if ((table.rows[0]?.length ?? 0) < 2) return null;
  return <>
    <Button tone="quiet" aria-haspopup="dialog" onPointerDown={(e) => e.preventDefault()} onClick={() => setSnapshot(table)}>{t.previewTitle}</Button>
    {snapshot && <Preview table={snapshot} close={() => setSnapshot(null)} />}
  </>;
}
