import { useState } from "react";
import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { MAX_PARAGRAPH_INDENT, PARAGRAPH_ALIGNMENTS, type ParagraphAlign } from "../../../../../editor-core/src/document/document/schema";
import { isEditorV5 } from "../../../../../editor-core/src/editor/extensions-v5";
import { sampleAHr } from "../../../../../../src/components/editor/commands/sample-a.messages.hr";
import sheet from "../shell/ogl-dialog.module.css";
import styles from "./StyleGuide.module.css";

const t = sampleAHr.style.layout;
const alignments = ["left", ...PARAGRAPH_ALIGNMENTS] as const;
const indents = Array.from({ length: MAX_PARAGRAPH_INDENT + 1 }, (_, step) => step);
type Alignment = "left" | ParagraphAlign;

function selected(editor: Editor) {
  if (editor.isDestroyed || !isEditorV5(editor)) return null;
  const { doc, selection } = editor.state;
  const rows: { pos: number; alignment: Alignment; indent: number }[] = [];
  doc.nodesBetween(selection.from, selection.to, (node, pos) => {
    if (node.type.name !== "paragraph") return;
    // Ending exactly at the start of the next paragraph leaves that paragraph alone.
    if (!selection.empty && pos + 1 === selection.to) return false;
    rows.push({ pos, alignment: node.attrs.align ?? "left", indent: node.attrs.indent });
    return false;
  });
  const first = rows[0];
  if (!first) return null;
  return { doc, selection, rows,
    alignment: rows.every((r) => r.alignment === first.alignment) ? first.alignment : "",
    indent: rows.every((r) => r.indent === first.indent) ? String(first.indent) : "",
  };
}

/** A single undo step. Mixed values are kept until explicitly changed. */
export function ParagraphLayout({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [target] = useState(() => selected(editor));
  const [alignment, setAlignment] = useState(target?.alignment ?? "");
  const [indent, setIndent] = useState(target?.indent ?? "");
  const [stale, setStale] = useState(false);
  if (!target) return null;
  const apply = () => {
    if (editor.isDestroyed || !editor.isEditable || editor.state.doc !== target.doc || !editor.state.selection.eq(target.selection)) {
      setStale(true);
      return;
    }
    const tr = closeHistory(editor.state.tr);
    const chosen = alignments.find((value) => value === alignment);
    const step = indents.find((value) => String(value) === indent);
    for (const row of target.rows) {
      const node = target.doc.nodeAt(row.pos)!;
      const next = chosen ?? row.alignment;
      const depth = step ?? row.indent;
      if (next === row.alignment && depth === row.indent) continue;
      tr.setNodeMarkup(row.pos, undefined, { ...node.attrs, align: next === "left" ? null : next, indent: depth });
    }
    if (tr.docChanged) {
      if (editor.state.storedMarks) tr.setStoredMarks(editor.state.storedMarks);
      editor.view.dispatch(tr);
    }
    onClose();
  };
  return <section className={styles.layout} aria-label={t.title}>
    <label className={sheet.field}><span>{t.alignment}</span>
      <select value={alignment} onChange={(e) => setAlignment(e.currentTarget.value)}>
        {!target.alignment && <option value="">{t.mixed}</option>}
        {alignments.map((a) => <option value={a} key={a}>{t[a]}</option>)}
      </select>
    </label>
    <label className={sheet.field}><span>{t.indent}</span>
      <select value={indent} onChange={(e) => setIndent(e.currentTarget.value)}>
        {!target.indent && <option value="">{t.mixed}</option>}
        {indents.map((i) => <option value={i} key={i}>{i === 0 ? t.none : i}</option>)}
      </select>
    </label>
    <button type="button" className={sheet.primary} onClick={apply}
      disabled={stale || (alignment === target.alignment && indent === target.indent)}>{t.apply}</button>
    {stale && <span role="alert">{t.changed}</span>}
  </section>;
}
