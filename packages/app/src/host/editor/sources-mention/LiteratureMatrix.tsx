"use client";

import { useState } from "react";
import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { TextSelection } from "@tiptap/pm/state";
import { Button, Checkbox, Dialog } from "@ductura/ui";
import { asAppChange } from "@/components/editor/origin/origin-tracker";
import { MAX_TABLE_CELLS, MAX_TABLE_CELL_CODE_POINTS } from "@/domain/document/schema";
import { validBlockAtom } from "@/editor/extensions-v4";
import { blockAtomToAttrs } from "@/editor/interop-v4";
import { useLocalEditor, useLocalSignedOut } from "@/components/editor/LocalDocument";
import { documentSources } from "@/components/editor/sources/proofs/proof-sources";
import { matrixHr as t } from "./literature-matrix.hr";

const maxSources = Math.floor(MAX_TABLE_CELLS / t.columns.length) - 1;

// Read only the public source labels and titles, never proofs, notes or PDF text.
function snapshot(editor: Editor) {
  const { doc, selection } = editor.state;
  const titles = new Map<string, { title: string; hasAuthors: boolean }>();
  const sources: unknown = doc.attrs.sources;
  if (Array.isArray(sources)) for (const source of sources) {
    if (typeof source?.title === "string") {
      titles.set(source.id, { title: source.title, hasAuthors: !!source.authors?.length });
    }
  }
  const options = documentSources({ attrs: doc.attrs }).map(({ id, label }) => {
    // Without authors the label already contains the title (and the year, if known).
    const source = titles.get(id);
    const full = source?.hasAuthors ? `${label}. ${source.title}` : label;
    const entry = source && Array.from(full).length > MAX_TABLE_CELL_CODE_POINTS ? source.title : full;
    return { id, entry: entry.replace(/[\r\n]+/gu, " ") };
  });
  const { $to } = selection;
  const pos = selection instanceof TextSelection && $to.depth === 1 && $to.parent.type.name === "paragraph"
    ? $to.after() : null;
  return { editor, doc, options, pos };
}

export function LiteratureMatrix() {
  const editor = useLocalEditor();
  const signedOut = useLocalSignedOut();
  const [initial, setInitial] = useState<ReturnType<typeof snapshot>>();
  const [selected, setSelected] = useState(new Set<string>());
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);
  if (!editor || signedOut || editor.isDestroyed || !editor.schema.nodes.table?.spec.attrs?.rows) return null;

  function close() {
    setInitial(undefined);
    setSelected(new Set());
    setError(undefined);
  }

  function insert() {
    if (!initial || !editor || editor.isDestroyed || !editor.isEditable || !selected.size) return setError(t.refused);
    if (initial.editor !== editor || initial.doc !== editor.state.doc) return setError(t.changed);
    if (initial.pos === null) return setError(t.position);
    if (selected.size > maxSources) return setError(t.limit(maxSources));
    const rows = [t.columns, ...initial.options.filter(({ id }) => selected.has(id)).map(({ entry }) => [entry, "", "", "", ""])];
    const table = validBlockAtom("table", { rows, header: true, title: t.title, stripes: false, landscape: false });
    if (!table) return setError(t.invalid);
    // A whole block at the boundary keeps the selected words, in either direction.
    const node = editor.schema.node("table", blockAtomToAttrs(table));
    const tr = closeHistory(editor.state.tr).insert(initial.pos, node);
    editor.view.dispatch(asAppChange(tr));
    if (editor.state.doc === initial.doc || editor.state.doc.nodeAt(initial.pos)?.type !== node.type) return setError(t.refused);
    close();
    setDone(true);
  }

  return <>
    <Button tone="quiet" aria-haspopup="dialog" onClick={() => {
      if (editor.isDestroyed || !editor.isEditable) return;
      setDone(false);
      setSelected(new Set());
      setError(undefined);
      setInitial(snapshot(editor));
    }}>{t.title}</Button>
    {done && <p role="status">{t.done}</p>}
    {initial?.editor === editor && <Dialog open sheet title={t.title} onClose={close}
      error={initial.pos === null ? t.position : error}
      actions={<>
        <Button tone="quiet" onClick={close}>{t.cancel}</Button>
        <Button disabled={!selected.size || initial.pos === null} onClick={insert}>{t.insert}</Button>
      </>}>
      <p>{t.hint}</p>
      <p>{t.copy}</p>
      <div style={{ overflowWrap: "anywhere" }}>
        {initial.options.map(({ id, entry }) => <Checkbox key={id} label={entry} checked={selected.has(id)}
          onChange={() => {
            const next = new Set(selected);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            setSelected(next);
            setError(undefined);
          }} />)}
      </div>
    </Dialog>}
  </>;
}
