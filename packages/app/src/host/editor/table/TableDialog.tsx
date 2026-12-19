"use client";

// ED-84: dijalog „Tablica”: ćelije (redak po retku, stupci odvojeni znakom |), zaglavlje, naslov i izvor.
// ED-OGL-4: izgled oglednog dijaloga (redaka i stupaca, zaglavlje, naslov). Retci i stupci su pogled na isti tekst ćelija.
// Rezultat izlazi kroz `onConfirm`; dijalog ne dira dokument.
import { Dialog } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import type { TableInput } from "../../../../../editor-core/src/editor/extensions-v4.ts";
import styles from "../shell/ogl-dialog.module.css";
import { Foot } from "../shell/sample-parts";
import {
  MAX_FIGURE_TEXT_CODE_POINTS, MAX_GRID_COLUMNS, MAX_GRID_ROWS, MAX_TABLE_CELLS, STARTER_CELLS, cellCountOf, codePoints, gridSizeOf, resizeGrid, tableInputOf,
} from "./table-commands.ts";
import { tableHr as t } from "./messages.hr.ts";

export type TableDialogProps = {
  open: boolean;
  /** Vrati false kad editor odbije tablicu: dijalog ostaje otvoren i zadržava unos. */
  onConfirm: (result: TableInput) => boolean | void;
  onClose: () => void;
};

const clamp = (value: number, max: number) => Math.min(max, Math.max(1, value));

export function TableDialog({ open, onConfirm, onClose }: TableDialogProps) {
  const [cells, setCells] = useState(STARTER_CELLS);
  const [header, setHeader] = useState(true);
  const [title, setTitle] = useState("");
  const [source, setSource] = useState("");
  const [refused, setRefused] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) { setCells(STARTER_CELLS); setHeader(true); setTitle(""); setSource(""); setRefused(false); }
  }, [open]);

  const cellCount = cellCountOf(cells);
  const titleLength = codePoints(title);
  const sourceLength = codePoints(source);
  const result = tableInputOf({ cells, header, title, source });
  const size = gridSizeOf(cells);
  const message = refused ? t.refused
    : titleLength > MAX_FIGURE_TEXT_CODE_POINTS ? t.tooLong(titleLength, MAX_FIGURE_TEXT_CODE_POINTS)
    : sourceLength > MAX_FIGURE_TEXT_CODE_POINTS ? t.tooLong(sourceLength, MAX_FIGURE_TEXT_CODE_POINTS)
    : cellCount > MAX_TABLE_CELLS ? t.tooMany(MAX_TABLE_CELLS)
    : cellCount > 0 && result === null ? t.invalid
    : undefined;
  const confirm = () => { if (result && onConfirm(result) === false) setRefused(true); };
  const edit = <T,>(set: (value: T) => void) => (value: T) => { set(value); setRefused(false); };
  const resize = (rows: number, columns: number) => { setCells(resizeGrid(cells, rows, columns)); setRefused(false); };
  const asked = (raw: string, max: number, keep: number) => { const n = Number.parseInt(raw, 10); return Number.isNaN(n) ? keep : clamp(n, max); };

  return (
    <Dialog open={open} sheet title={t.dialogTitle} onClose={onClose} error={message} initialFocus={first}>
      {/* The sample's order: the title, rows and columns, the header check; the cells and the source are ours. */}
      <label className={styles.field}><span>{t.title}</span>
        <input type="text" value={title} onChange={(event) => edit(setTitle)(event.target.value)} />
        <small className={styles.note}>{t.counter(titleLength, MAX_FIGURE_TEXT_CODE_POINTS)}</small></label>
      <div className={styles.grid2}>
        <label className={styles.field}><span>{t.rows}</span>
          <input ref={first} type="number" min={1} max={MAX_GRID_ROWS} value={size.rows} data-table-rows=""
            onChange={(event) => resize(asked(event.target.value, MAX_GRID_ROWS, size.rows), size.columns)} /></label>
        <label className={styles.field}><span>{t.columns}</span>
          <input type="number" min={1} max={MAX_GRID_COLUMNS} value={size.columns} data-table-columns=""
            onChange={(event) => resize(size.rows, asked(event.target.value, MAX_GRID_COLUMNS, size.columns))} /></label>
      </div>
      <label className={styles.check}>
        <input type="checkbox" checked={header} onChange={(event) => edit(setHeader)(event.target.checked)} />{t.header}
      </label>
      <label className={styles.field}><span>{t.cells}</span>
        <textarea value={cells} rows={6} spellCheck={false} data-table-cells="" onChange={(event) => edit(setCells)(event.target.value)} />
        <small className={styles.note}>{cellCount === 0 ? t.empty : t.cellsHint}</small></label>
      <label className={styles.field}><span>{t.source}</span>
        <input type="text" value={source} placeholder={t.sourcePlaceholder} onChange={(event) => edit(setSource)(event.target.value)} />
        <small className={styles.note}>{t.counter(sourceLength, MAX_FIGURE_TEXT_CODE_POINTS)}</small></label>
      <Foot cancel={t.cancel} onCancel={onClose} label={t.confirm} icon="Table2" onPrimary={confirm} disabled={result === null} />
    </Dialog>
  );
}
