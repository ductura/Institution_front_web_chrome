"use client";

// ED-84: dijalog „Tablica”: ćelije (redak po retku, stupci odvojeni znakom |), zaglavlje, naslov i izvor.
// Rezultat izlazi kroz `onConfirm`; dijalog ne dira dokument.
import { Button, Checkbox, Dialog, TextArea, TextField } from "@ductura/ui";
import { useEffect, useState } from "react";

import type { TableInput } from "../../../../../editor-core/src/editor/extensions-v4.ts";
import { MAX_FIGURE_TEXT_CODE_POINTS, MAX_TABLE_CELLS, STARTER_CELLS, codePoints, parseCells, tableInputOf } from "./table-commands.ts";
import { tableHr as t } from "./messages.hr.ts";

export type TableDialogProps = {
  open: boolean;
  /** Vrati false kad editor odbije tablicu: dijalog ostaje otvoren i zadržava unos. */
  onConfirm: (result: TableInput) => boolean | void;
  onClose: () => void;
};

export function TableDialog({ open, onConfirm, onClose }: TableDialogProps) {
  const [cells, setCells] = useState(STARTER_CELLS);
  const [header, setHeader] = useState(true);
  const [title, setTitle] = useState("");
  const [source, setSource] = useState("");
  const [refused, setRefused] = useState(false);
  useEffect(() => {
    if (open) { setCells(STARTER_CELLS); setHeader(true); setTitle(""); setSource(""); setRefused(false); }
  }, [open]);

  const rows = parseCells(cells);
  const cellCount = rows ? rows.length * rows[0]!.length : 0;
  const titleLength = codePoints(title);
  const sourceLength = codePoints(source);
  const result = tableInputOf({ cells, header, title, source });
  const message = refused ? t.refused
    : titleLength > MAX_FIGURE_TEXT_CODE_POINTS ? t.tooLong(titleLength, MAX_FIGURE_TEXT_CODE_POINTS)
    : sourceLength > MAX_FIGURE_TEXT_CODE_POINTS ? t.tooLong(sourceLength, MAX_FIGURE_TEXT_CODE_POINTS)
    : cellCount > MAX_TABLE_CELLS ? t.tooMany(MAX_TABLE_CELLS)
    : rows !== null && result === null ? t.invalid
    : undefined;
  const confirm = () => { if (result && onConfirm(result) === false) setRefused(true); };
  const edit = <T,>(set: (value: T) => void) => (value: T) => { set(value); setRefused(false); };

  return (
    <Dialog open={open} title={t.dialogTitle} onClose={onClose} error={message}
      actions={<>
        <Button type="button" tone="quiet" onClick={onClose}>{t.cancel}</Button>
        <Button type="button" disabled={result === null} onClick={confirm}>{t.confirm}</Button>
      </>}>
      <p>{t.dialogHint}</p>
      <TextField label={t.title} value={title} hint={t.counter(titleLength, MAX_FIGURE_TEXT_CODE_POINTS)}
        onChange={(event) => edit(setTitle)(event.target.value)} />
      <TextArea label={t.cells} value={cells} rows={6} hint={rows === null ? t.empty : t.cellsHint} spellCheck={false}
        data-table-cells="" onChange={(event) => edit(setCells)(event.target.value)} />
      <Checkbox label={t.header} checked={header} onChange={(event) => edit(setHeader)(event.target.checked)} />
      <TextField label={t.source} value={source} placeholder={t.sourcePlaceholder} hint={t.counter(sourceLength, MAX_FIGURE_TEXT_CODE_POINTS)}
        onChange={(event) => edit(setSource)(event.target.value)} />
    </Dialog>
  );
}
