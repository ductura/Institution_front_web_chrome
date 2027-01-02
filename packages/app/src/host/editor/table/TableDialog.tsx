"use client";

// TABLICA-IZRADA: "Tablica" makes an empty table first, the text comes after it on the sheet. A grid of squares gives the
// size (mouse, or arrows and Enter); the fields below take an exact number, on a phone with + and −. It never touches the
// document: the size goes out through `onConfirm`.
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { OglButton, OglCheck, OglFoot, OglModal, OglNote, oglStyles } from "../../../../../../src/components/editor/ogl-modal/OglModal";
import { OglGlyph } from "../ogl-naredbe-b/OglRow";
import { MAX_GRID_COLUMNS, MAX_GRID_ROWS, type TableRequest, type TableSize } from "./table-commands.ts";
import { tableHr as t } from "./messages.hr.ts";
import { timelineHr as timeline } from "./timeline.messages.hr.ts";
import { measurementHr as measurement } from "./measurement.messages.hr.ts";
import { MEASUREMENT_HEADER } from "./measurement.ts";
import styles from "./TableDialog.module.css";
import { TableFileImport } from "./TableFileImport.tsx";
import type { ImportedTable } from "./table-import.ts";

export type TableDialogProps = {
  open: boolean;
  /** False when the editor refuses the table: the dialog stays open and says so. */
  onConfirm: (size: TableRequest) => boolean | void;
  /** Present when text is selected: it can become the table instead. */
  onConvert?: (() => void) | undefined;
  /** A table read from a CSV or .xlsx file; false when the editor refuses it. */
  onImport?: ((table: ImportedTable) => boolean) | undefined;
  onClose: () => void;
};

const START: TableSize = { rows: 3, columns: 3 };
const SQUARES: TableSize = { rows: 8, columns: MAX_GRID_COLUMNS };
const MAX = { rows: MAX_GRID_ROWS, columns: MAX_GRID_COLUMNS, events: MAX_GRID_ROWS - 1 };
const STEPS: Readonly<Record<string, readonly [keyof TableSize, 1 | -1]>> = {
  ArrowDown: ["rows", 1], ArrowUp: ["rows", -1], ArrowRight: ["columns", 1], ArrowLeft: ["columns", -1],
};

/** The size of the grid from its corner to the square under the pointer. */
function squareOf(target: EventTarget): TableSize | null {
  const square = target instanceof HTMLElement ? target.dataset["square"]?.split(",") : undefined;
  return square ? { rows: Number(square[0]), columns: Number(square[1]) } : null;
}

export function TableDialog({ open, onConfirm, onConvert, onImport, onClose }: TableDialogProps) {
  const [size, setSize] = useState(START);
  const [events, setEvents] = useState<number | null>(null);
  const [refused, setRefused] = useState(false);
  const [measuring, setMeasuring] = useState(false);
  const grid = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (open) { setSize(START); setEvents(null); setMeasuring(false); setRefused(false); } }, [open]);
  if (!open) return null;

  const showTimeline = events !== null && !onConvert;
  const showMeasurement = measuring && !onConvert;
  const set = (name: keyof typeof MAX, value: number) => {
    setRefused(false);
    if (Number.isNaN(value)) return;
    const count = Math.min(MAX[name], Math.max(1, value));
    if (name === "events") setEvents(count);
    else setSize((was) => ({ ...was, [name]: count }));
  };
  const insert = (asked: TableSize) => { setSize(asked); if (onConfirm(asked) === false) setRefused(true); };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    set(step[0], size[step[0]] + step[1]);
  };
  const step = (glyph: "Plus" | "Minus", label: string, disabled: boolean, onClick: () => void) => (
    <button type="button" className={oglStyles.ib} aria-label={label} title={label} disabled={disabled} onClick={onClick}><OglGlyph name={glyph} /></button>
  );
  const field = (name: keyof typeof MAX, label: string, less: string, more: string) => {
    const value = name === "events" ? events ?? 3 : size[name];
    return (
      <div className={styles.count}>
        <label htmlFor={`table-${name}`}>{label}</label>
        {step("Minus", less, value <= 1, () => set(name, value - 1))}
        <span><input id={`table-${name}`} type="number" inputMode="numeric" min={1} max={MAX[name]} value={value} data-table-size={name}
          onChange={(event) => set(name, Number.parseInt(event.target.value, 10))} /></span>
        {step("Plus", more, value >= MAX[name], () => set(name, value + 1))}
      </div>
    );
  };

  const primary = showMeasurement ? <OglButton kind="primary" onClick={() => {
    if (onConfirm({ rows: 4, columns: MEASUREMENT_HEADER.length, template: "measurement" }) === false) setRefused(true);
  }}>{measurement.insert}</OglButton> : showTimeline ? <OglButton kind="primary" onClick={() => {
    if (onConfirm({ rows: events + 1, columns: 2, template: "timeline" }) === false) setRefused(true);
  }}>{timeline.insert}</OglButton> : <OglButton kind="primary" onClick={() => insert(size)}>{t.confirm}</OglButton>;

  return (
    <OglModal title={t.dialogTitle} onClose={onClose} initialFocus={grid} error={refused ? t.refused : undefined}>
      {onConvert ? <OglNote>{timeline.selection}</OglNote> :
        <OglCheck label={timeline.title} checked={showTimeline} onChange={() => { setEvents(showTimeline ? null : 3); setMeasuring(false); setRefused(false); }} />}
      {!onConvert && <OglCheck label={measurement.toggle} checked={showMeasurement} onChange={() => { setMeasuring(!measuring); setEvents(null); setRefused(false); }} />}
      {showMeasurement ? <OglNote>{measurement.hint}</OglNote> : showTimeline ? <>
        <OglNote>{timeline.hint}</OglNote>
        <div className={styles.counts}>{field("events", timeline.events, timeline.fewer, timeline.more)}</div>
      </> : <>
        <button ref={grid} type="button" className={styles.grid} aria-label={t.insertSize(size.rows, size.columns)} aria-describedby="table-grid-keys" data-table-grid=""
          onPointerMove={(event) => { const at = squareOf(event.target); if (at && (at.rows !== size.rows || at.columns !== size.columns)) setSize(at); }}
          onKeyDown={onKeyDown} onClick={(event) => insert(squareOf(event.target) ?? size)}>
          {Array.from({ length: SQUARES.rows * SQUARES.columns }, (_, index) => {
            const row = Math.floor(index / SQUARES.columns) + 1, column = (index % SQUARES.columns) + 1;
            return <span key={index} data-square={`${row},${column}`} data-on={(row <= size.rows && column <= size.columns) || undefined} data-head={row === 1 || undefined} />;
          })}
        </button>
        <p id="table-grid-keys" className="visually-hidden">{t.gridKeys}</p>
        <div className={styles.size} role="status" data-table-size-said="">{t.size(size.rows, size.columns)}</div>
        <div className={styles.counts}>
          {field("rows", t.rows, t.fewerRows, t.moreRows)}
          {field("columns", t.columns, t.fewerColumns, t.moreColumns)}
        </div>
      </>}
      {onImport && !onConvert && !showTimeline
        ? <TableFileImport onImport={(table) => { if (!onImport(table)) setRefused(true); }}>{primary}</TableFileImport>
        : <OglFoot>
          {onConvert && <OglButton kind="quiet" onClick={onConvert}>{t.fromText}</OglButton>}
          {primary}
        </OglFoot>}
    </OglModal>
  );
}
