"use client";

// ED-84: dijalog „Tablica”: naslov, broj redaka i stupaca, zaglavlje; ćelije i izvor su naša dopuna, sklopljena.
// ED-PARITET-STUDENT: okvir, redoslijed i prazna tablica 3 x 3 kao u oglednom radu (tools.js, `table`).
// Rezultat izlazi kroz `onConfirm`; dijalog ne dira dokument.
import { useEffect, useState } from "react";

import type { TableInput } from "../../../../../editor-core/src/editor/extensions-v4.ts";
import { OglButton, OglCheck, OglField, OglFoot, OglModal, oglStyles } from "../../../../../../src/components/editor/ogl-modal/OglModal";
import { OglGlyph } from "../ogl-naredbe-b/OglRow";
import { More } from "../rules/RuleRows";
import {
  MAX_FIGURE_TEXT_CODE_POINTS, MAX_GRID_COLUMNS, MAX_GRID_ROWS, MAX_TABLE_CELLS, cellCountOf, codePoints, gridSizeOf, resizeGrid, tableInputOf,
} from "./table-commands.ts";
import { tableHr as t } from "./messages.hr.ts";

export type TableDialogProps = {
  open: boolean;
  /** Vrati false kad editor odbije tablicu: dijalog ostaje otvoren i zadržava unos. */
  onConfirm: (result: TableInput) => boolean | void;
  onClose: () => void;
};

const START = { rows: 3, columns: 3 };
const START_CELLS = resizeGrid("", START.rows, START.columns);

/** The counter speaks up only near the limit; the sample has none. */
const nearLimit = (length: number) => length > MAX_FIGURE_TEXT_CODE_POINTS * 0.9;

const clamp = (value: number, max: number) => Math.min(max, Math.max(1, value));

export function TableDialog({ open, onConfirm, onClose }: TableDialogProps) {
  const [cells, setCells] = useState(START_CELLS);
  const [size, setSize] = useState(START);
  const [header, setHeader] = useState(true);
  const [title, setTitle] = useState("");
  const [source, setSource] = useState("");
  const [refused, setRefused] = useState(false);
  useEffect(() => {
    if (open) { setCells(START_CELLS); setSize(START); setHeader(true); setTitle(""); setSource(""); setRefused(false); }
  }, [open]);
  if (!open) return null;

  const cellCount = cellCountOf(cells);
  const titleLength = codePoints(title);
  const sourceLength = codePoints(source);
  const result = tableInputOf({ cells, header, title, source }, size);
  const message = refused ? t.refused
    : titleLength > MAX_FIGURE_TEXT_CODE_POINTS ? t.tooLong(titleLength, MAX_FIGURE_TEXT_CODE_POINTS)
    : sourceLength > MAX_FIGURE_TEXT_CODE_POINTS ? t.tooLong(sourceLength, MAX_FIGURE_TEXT_CODE_POINTS)
    : cellCount > MAX_TABLE_CELLS ? t.tooMany(MAX_TABLE_CELLS)
    : result === null ? t.invalid
    : undefined;
  const confirm = () => { if (result && onConfirm(result) === false) setRefused(true); };
  const edit = <T,>(set: (value: T) => void) => (value: T) => { set(value); setRefused(false); };
  const resize = (rows: number, columns: number) => { setCells(resizeGrid(cells, rows, columns)); setSize({ rows, columns }); setRefused(false); };
  // Cleared cells keep the asked size: what goes in is then an empty table.
  const write = (text: string) => { setCells(text); if (cellCountOf(text) > 0) setSize(gridSizeOf(text)); setRefused(false); };
  const asked = (raw: string, max: number, keep: number) => { const n = Number.parseInt(raw, 10); return Number.isNaN(n) ? keep : clamp(n, max); };

  return (
    <OglModal title={t.dialogTitle} onClose={onClose} error={message}>
      <OglField name={t.title}>
        <input type="text" data-work-text="" value={title} onChange={(event) => edit(setTitle)(event.target.value)} />
        {nearLimit(titleLength) ? <small>{t.counter(titleLength, MAX_FIGURE_TEXT_CODE_POINTS)}</small> : null}
      </OglField>
      <div className={oglStyles.grid2}>
        <OglField name={t.rows}>
          <input type="number" min={1} max={MAX_GRID_ROWS} value={size.rows} data-table-rows=""
            onChange={(event) => resize(asked(event.target.value, MAX_GRID_ROWS, size.rows), size.columns)} />
        </OglField>
        <OglField name={t.columns}>
          <input type="number" min={1} max={MAX_GRID_COLUMNS} value={size.columns} data-table-columns=""
            onChange={(event) => resize(size.rows, asked(event.target.value, MAX_GRID_COLUMNS, size.columns))} />
        </OglField>
      </div>
      <OglCheck label={t.header} checked={header} onChange={() => edit(setHeader)(!header)} />
      <More summary={t.more}>
        <OglField name={t.cells}>
          <textarea data-work-text="" value={cells} rows={6} spellCheck={false} data-table-cells="" onChange={(event) => write(event.target.value)} />
          <small>{t.cellsHint}</small>
        </OglField>
        <OglField name={t.source}>
          <input type="text" data-work-text="" value={source} placeholder={t.sourcePlaceholder} onChange={(event) => edit(setSource)(event.target.value)} />
          {nearLimit(sourceLength) ? <small>{t.counter(sourceLength, MAX_FIGURE_TEXT_CODE_POINTS)}</small> : null}
        </OglField>
      </More>
      <OglFoot>
        <OglButton kind="quiet" onClick={onClose}>{t.cancel}</OglButton>
        <OglButton kind="primary" onClick={confirm} disabled={result === null}><OglGlyph name="Table2" />{t.confirm}</OglButton>
      </OglFoot>
    </OglModal>
  );
}
