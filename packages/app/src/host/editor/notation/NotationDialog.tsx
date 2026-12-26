"use client";

// TEH-7: the window "Popis oznaka". One row for each symbol of the formulas, and the rows the student
// already wrote into the work. The meaning is only ever what the student types.
import { useState } from "react";
import type { Node } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

import { OglButton, OglField, OglFoot, OglModal, OglNote, oglStyles } from "../../../../../../src/components/editor/ogl-modal/OglModal";

import { checkNotation, findSymbols, readNotation, writeNotation } from "./notation";
import { notationHr as t } from "./messages.hr";

type Row = { symbol: string; meaning: string; where: string };

/** What the window needs of the editor. */
export type NotationEditor = {
  readonly isEditable: boolean;
  readonly isDestroyed: boolean;
  readonly state: { readonly doc: Node; readonly tr: Transaction };
  readonly view: { dispatch(tr: Transaction): void };
};

export function notationRows(doc: Node): Row[] {
  const written = readNotation(doc);
  const found = findSymbols(doc);
  const where = (formulas: readonly string[] | undefined) =>
    formulas === undefined ? t.notInFormulas : formulas.length === 0 ? t.inText : t.inFormulas(formulas);
  const symbols = [...new Set([...found.map((x) => x.symbol), ...written.map((x) => x.symbol)])].sort((a, b) => a.localeCompare(b, "hr"));
  return symbols.flatMap((symbol) => {
    const own = written.filter((x) => x.symbol === symbol);
    const place = where(found.find((x) => x.symbol === symbol)?.formulas);
    return (own.length ? own : [{ symbol, meaning: "" }]).map((x) => ({ ...x, where: place }));
  });
}

export function NotationDialog({ editor, onClose }: { editor: NotationEditor; onClose: () => void }) {
  const [initial] = useState(() => ({ doc: editor.state.doc, rows: notationRows(editor.state.doc) }));
  const [rows, setRows] = useState(initial.rows);
  const [error, setError] = useState<string>();
  const warnings = checkNotation(rows);

  function save() {
    const tr = editor.state.tr;
    if (editor.isDestroyed || !editor.isEditable || editor.state.doc !== initial.doc || !writeNotation(tr, rows)) return setError(t.error);
    if (tr.docChanged) editor.view.dispatch(tr);
    onClose();
  }

  return (
    <OglModal wide title={t.title} error={error} onClose={onClose}>
      {rows.length === 0 ? <p>{t.empty}</p> : rows.map((row, index) => (
        <OglField key={index} name={<>{row.symbol} <small>{row.where}</small></>}>
          <input type="text" aria-label={t.meaning(row.symbol)} value={row.meaning}
            onChange={(event) => setRows(rows.map((x, i) => i === index ? { ...x, meaning: event.target.value } : x))} />
        </OglField>
      ))}
      <div role="status">{warnings.map((warning) => <p key={warning} className={oglStyles.error}>{warning}</p>)}</div>
      <OglFoot>
        <OglButton kind="quiet" onClick={onClose}>{t.cancel}</OglButton>
        {rows.length === 0 ? null : <OglButton kind="primary" icon="Check" onClick={save}>{t.save}</OglButton>}
      </OglFoot>
      {rows.length === 0 ? null : <OglNote>{t.note}</OglNote>}
    </OglModal>
  );
}
