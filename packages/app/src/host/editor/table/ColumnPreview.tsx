"use client";

import { memo, useRef, useState, type PointerEvent } from "react";
import { Button, Dialog } from "@ductura/ui";
import { coveredCells, type TableState } from "../../../../../../src/components/editor/rich/table-image/table-ops";
import { equalWidths, moveEdge } from "../../../../../editor-core/src/editor/column-widths.ts";
import { tableHr as t } from "./messages.hr";
import styles from "./ColumnPreview.module.css";

/** The narrowest column of the preview, and of a table that keeps its widths. */
const PREVIEW_MIN = 50, KEPT_MIN = 25;

/** Integer units per column. A resize only borrows from the adjacent column. */
export function resized(widths: readonly number[], index: number, delta: number, min = PREVIEW_MIN): readonly number[] {
  const next = moveEdge(widths, index, delta, min);
  return next.every((width, at) => width === widths[at]) ? widths : next;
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

/** ED-POB-65: `save` keeps the widths in the table (document v5); v4 has no field for them, so there they stay a preview. */
export function ColumnPreview({ table, close, save }: { table: TableState; close: () => void; save?: (widths: number[]) => void }) {
  const count = table.rows[0]!.length;
  const [widths, setWidths] = useState<readonly number[]>(() => table.columnWidths ?? equalWidths(count));
  const drag = useRef<Drag | null>(null);
  const total = 100 * count, min = save ? KEPT_MIN : PREVIEW_MIN;
  const title = save ? t.widths : t.previewTitle;
  function end(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    if (e.type !== "pointerup" || d.full !== e.currentTarget.parentElement?.getBoundingClientRect().width) setWidths(d.start);
  }
  let edge = 0;
  return <Dialog open sheet wide title={title} onClose={close} actions={<>
    <Button tone="quiet" onClick={() => setWidths(equalWidths(count))}>{t.equal}</Button>
    {save ? <Button onClick={() => { save([...widths]); close(); }}>{t.saveWidths}</Button> : <Button onClick={close}>{t.previewClose}</Button>}
  </>}>
    <p className={styles.hint}>{save ? t.widthsHint : t.previewHint}</p>
    <div className={styles.viewport}>
      <div className={styles.ruler} style={{ minWidth: count * 88 }}>
        {widths.slice(0, -1).map((w, index) => {
          edge += w;
          const maximum = w + widths[index + 1]! - Math.min(min, widths[index + 1]!);
          return <button type="button" key={index} role="slider" aria-label={t.columnSize(index + 1)}
            aria-valuemin={Math.min(min, w)} aria-valuemax={maximum} aria-valuenow={w} aria-valuetext={t.share(w / count)}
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
              if (d && d.id === e.pointerId) setWidths(resized(d.start, d.index, (e.clientX - d.x) * total / d.full, min));
            }}
            onPointerCancel={end} onPointerUp={end} onLostPointerCapture={end}
            onKeyDown={(e) => {
              if (drag.current) return;
              const step = e.shiftKey ? 10 : 1;
              const change = e.key === "ArrowRight" || e.key === "ArrowUp" ? step
                : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -step
                : e.key === "Home" ? min - w : e.key === "End" ? maximum - w : null;
              if (change !== null) { e.preventDefault(); setWidths(resized(widths, index, change, min)); }
            }}>↔</button>;
        })}
        <table aria-label={title}>
          <colgroup>{widths.map((w, i) => <col key={i} style={{ width: w / count + "%" }} />)}</colgroup>
          <Cells table={table} />
        </table>
      </div>
    </div>
  </Dialog>;
}
