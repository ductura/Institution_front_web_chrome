/**
 * SVI-ALATI: the tools that take a short entry in the window itself, the size of a table and the text of a footnote.
 * The page offers how each goes into the work (StudentToolbar); where it offers none, the tool opens its own dialog as before.
 */
import type { Editor } from "@tiptap/core";
import type { KeyboardEvent } from "react";

import type { FieldSource } from "@/editor";

import type { NoteFieldEvents } from "../footnotes/use-note-field";
import { editorCommandsHr } from "./messages.hr";
import styles from "./tool-forms.module.css";

const t = editorCommandsHr.allTools;

export type ToolForms = {
  insertTable?: (rows: number, columns: number) => boolean;
  /** `fits`: whether a footnote may stand where the caret is, asked before anything is written. */
  footnote?: { fits: () => boolean; insert: (text: string, from?: FieldSource | null) => boolean };
};
const offered = new WeakMap<Editor, ToolForms>();

export function offerToolForms(editor: Editor, forms: ToolForms): () => void {
  offered.set(editor, forms);
  return () => { if (offered.get(editor) === forms) offered.delete(editor); };
}
export const toolFormsOf = (editor: Editor | null): ToolForms => (editor && !editor.isDestroyed && offered.get(editor)) || {};

export type TableSize = { readonly rows: number; readonly columns: number };
export const GRID: TableSize = { rows: 4, columns: 8 };
export const FIRST_SIZE: TableSize = { rows: 3, columns: 3 };
const form = (n: number) => (n === 1 ? 0 : n < 5 ? 1 : 2);
export const sizeText = ({ rows, columns }: TableSize) => `${rows} ${t.rows[form(rows)]}, ${columns} ${t.columns[form(columns)]}`;

const STEPS: Readonly<Record<string, readonly [number, number]>> = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] };

/** The size of a table on a small grid: a press or the arrows choose the last cell, the gold button inserts. */
export function TableGrid({ size, onSize, onPick }: {
  size: TableSize; onSize: (size: TableSize) => void;
  /** In the toolbar's quick grid a click or Enter inserts immediately. Arrows still only move. */
  onPick?: (size: TableSize) => void;
}) {
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const rows = Math.min(GRID.rows, Math.max(1, size.rows + step[0]));
    const columns = Math.min(GRID.columns, Math.max(1, size.columns + step[1]));
    onSize({ rows, columns });
    event.currentTarget.querySelectorAll("button")[(rows - 1) * GRID.columns + columns - 1]?.focus();
  };
  return (
    <div className={styles.grid} role="group" aria-label={t.size} data-table-size="" onKeyDown={onKey}>
      {Array.from({ length: GRID.rows * GRID.columns }, (_, at) => {
        const cell = { rows: Math.floor(at / GRID.columns) + 1, columns: (at % GRID.columns) + 1 };
        const last = cell.rows === size.rows && cell.columns === size.columns;
        return <button key={at} type="button" tabIndex={last ? 0 : -1} aria-label={sizeText(cell)} aria-pressed={last}
          data-in={cell.rows <= size.rows && cell.columns <= size.columns ? "" : undefined}
          onPointerMove={onPick ? event => {
            if (last || event.pointerType !== "mouse") return;
            onSize(cell);
            event.currentTarget.focus({ preventScroll: true });
          } : undefined}
          onClick={() => (onPick ?? onSize)(cell)} />;
      })}
    </div>
  );
}

export function NoteField({ text, invalid, events, onText }: { text: string; invalid: boolean; events?: NoteFieldEvents; onText: (text: string) => void }) {
  return <>
    <textarea className={styles.note} data-work-text="" rows={3} aria-label={t.noteText} placeholder={t.notePlaceholder} value={text} aria-invalid={invalid || undefined}
      aria-describedby={invalid ? "all-tools-note-error" : undefined} {...events} onChange={(event) => onText(event.target.value)} />
    {invalid ? <p id="all-tools-note-error" role="alert">{t.noteInvalid}</p> : null}
  </>;
}
