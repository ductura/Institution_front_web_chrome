import { lazy, Suspense, useState } from "react";
import type { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { MAX_PARAGRAPH_INDENT, PARAGRAPH_ALIGNMENTS, type ParagraphAlign, type ParagraphStyle } from "../../../../../editor-core/src/document/document/schema";
import { LAYOUT_FLAGS, type TabStop } from "../../../../../editor-core/src/document/document/layout-v5";
import { PARAGRAPH_DEFINITIONS } from "../../../../../editor-core/src/document/document/section-v5";
import { isEditorV5 } from "../../../../../editor-core/src/editor/extensions-v5";
import { styleOf } from "../../../../../editor-core/src/editor/paragraph-styles";
import { sampleAHr } from "../../../../../../src/components/editor/commands/sample-a.messages.hr";
import { OglField, oglStyles } from "../../../../../../src/components/editor/ogl-modal/OglModal";
import { flagOf, sameValue, SPACING_KEYS, withLayout, type Flag, type Flags, type Spacing } from "./paragraph-spacing-keys";
import styles from "./StyleGuide.module.css";

const ParagraphSpacing = lazy(() => import("./ParagraphSpacing").then((module) => ({ default: module.ParagraphSpacing }))
  // The rest of the dialog works without these fields (offline, or a new release).
  .catch(() => ({ default: () => null })));

const t = sampleAHr.style.layout;
const indents = Array.from({ length: MAX_PARAGRAPH_INDENT + 1 }, (_, step) => step);

/** The value of the field for a paragraph that is neither a term nor a description. */
const NONE = "none";

function selected(editor: Editor) {
  if (editor.isDestroyed || !isEditorV5(editor)) return null;
  const { doc, selection } = editor.state;
  const rows: { pos: number; alignment: ParagraphAlign; indent: number; style?: ParagraphStyle; definition: string; flags: Record<Flag, boolean>; spacing: Spacing; tabs?: TabStop[] }[] = [];
  doc.nodesBetween(selection.from, selection.to, (node, pos) => {
    if (node.type.name !== "paragraph") return;
    // Ending exactly at the start of the next paragraph leaves that paragraph alone.
    if (!selection.empty && pos + 1 === selection.to) return false;
    const style = styleOf(doc, node);
    rows.push({ pos, alignment: node.attrs.align ?? style?.align ?? "left", indent: node.attrs.indent ?? style?.indent ?? 0, style, definition: node.attrs.definition ?? NONE,
      tabs: node.attrs.layout?.tabStops ?? style?.layout?.tabStops,
      flags: Object.fromEntries(LAYOUT_FLAGS.map((flag) => [flag, flagOf(flag, node.attrs.layout, style)])) as Record<Flag, boolean>,
      spacing: Object.fromEntries(SPACING_KEYS.map((key) => [key, node.attrs.layout?.[key] ?? style?.layout?.[key]])) as Spacing });
    return false;
  });
  const first = rows[0];
  if (!first) return null;
  const alignment: ParagraphAlign | "" = rows.every((r) => r.alignment === first.alignment) ? first.alignment : "";
  return { doc, selection, rows, alignment,
    indent: rows.every((r) => r.indent === first.indent) ? String(first.indent) : "",
    definition: rows.every((r) => r.definition === first.definition) ? first.definition : "",
    flags: Object.fromEntries(LAYOUT_FLAGS.map((flag) => [flag, rows.every((r) => r.flags[flag] === first.flags[flag]) ? first.flags[flag] : null])) as Flags,
    spacing: Object.fromEntries(SPACING_KEYS.map((key) => [key, rows.every((r) => sameValue(r.spacing[key], first.spacing[key])) ? first.spacing[key] : null])) as Spacing,
    // `null`: the selected paragraphs have different stops.
    tabs: rows.every((r) => sameValue(r.tabs, first.tabs)) ? first.tabs : null,
  };
}

/** "Left" is written only over a style that aligns otherwise (§2.24); without one it is no alignment. */
const ownAlign = (align: ParagraphAlign, style: ParagraphStyle | undefined) =>
  (align === "left" && (style?.align ?? "left") === "left" ? null : align);

/** The alignment shared by the selected paragraphs ("" when mixed); null where paragraphs carry none or no paragraph is selected. */
export const alignmentOf = (editor: Editor | null): ParagraphAlign | "" | null => (editor ? selected(editor)?.alignment ?? null : null);

/** Aligns the selected paragraphs in one undo step; false when none is selected or the work cannot be changed. */
export function alignSelection(editor: Editor | null, align: ParagraphAlign): boolean {
  const target = editor?.isEditable ? selected(editor) : null;
  if (!editor || !target) return false;
  const tr = closeHistory(editor.state.tr);
  for (const { pos, alignment, style } of target.rows) {
    if (alignment !== align) tr.setNodeMarkup(pos, undefined, { ...target.doc.nodeAt(pos)!.attrs, align: ownAlign(align, style) });
  }
  if (tr.docChanged) {
    if (editor.state.storedMarks) tr.setStoredMarks(editor.state.storedMarks);
    editor.view.dispatch(tr);
  }
  return true;
}

/** A single undo step. Mixed values are kept until explicitly changed. */
export function ParagraphLayout({ editor, onClose, assignmentId }: { editor: Editor; onClose: () => void; assignmentId?: string }) {
  const [target] = useState(() => selected(editor));
  const [alignment, setAlignment] = useState<string>(target?.alignment ?? "");
  const [indent, setIndent] = useState(target?.indent ?? "");
  const [definition, setDefinition] = useState(target?.definition ?? "");
  const [flags, setFlags] = useState<Flags | undefined>(target?.flags);
  const [spacing, setSpacing] = useState<Spacing | undefined>(target?.spacing);
  const [stale, setStale] = useState(false);
  // Untouched until a stop is edited; `invalid` holds the dialog back.
  const [tabs, setTabs] = useState<TabStop[] | undefined | "invalid" | "same">("same");
  // ED-POB-63: a work from before document v5 says why the two fields are missing here.
  if (!editor.isDestroyed && !isEditorV5(editor)) return <p className={styles.older} data-layout-older="">{t.older}</p>;
  if (!target || !flags || !spacing) return null;
  const spaced = SPACING_KEYS.filter((key) => !sameValue(spacing[key], target.spacing[key]));
  const apply = () => {
    if (editor.isDestroyed || !editor.isEditable || editor.state.doc !== target.doc || !editor.state.selection.eq(target.selection)) {
      setStale(true);
      return;
    }
    const tr = closeHistory(editor.state.tr);
    const chosen = PARAGRAPH_ALIGNMENTS.find((value) => value === alignment);
    const step = indents.find((value) => String(value) === indent);
    for (const row of target.rows) {
      const node = target.doc.nodeAt(row.pos)!;
      const next = chosen ?? row.alignment;
      const depth = step ?? row.indent;
      const kind = definition || row.definition;
      const changed = [
        ...LAYOUT_FLAGS.flatMap((flag) => {
          const value = flags[flag];
          return value === null || value === row.flags[flag] ? [] : [[flag, value] as const];
        }),
        ...spaced.filter((key) => !sameValue(spacing[key], row.spacing[key])).map((key) => [key, spacing[key]] as const),
        ...(Array.isArray(tabs) || tabs === undefined ? (sameValue(tabs, row.tabs) ? [] : [["tabStops", tabs] as const]) : []),
      ];
      if (next === row.alignment && depth === row.indent && kind === row.definition && !changed.length) continue;
      // Only what is changed is written: a value the paragraph takes from its style stays the style's.
      tr.setNodeMarkup(row.pos, undefined, { ...node.attrs,
        ...(next !== row.alignment && { align: ownAlign(next, row.style) }),
        ...(depth !== row.indent && { indent: depth || (row.style?.indent ? 0 : null) }),
        definition: kind === NONE ? null : kind,
        ...(changed.length && { layout: withLayout(node.attrs.layout, row.style, changed) }),
      });
    }
    if (tr.docChanged) {
      if (editor.state.storedMarks) tr.setStoredMarks(editor.state.storedMarks);
      editor.view.dispatch(tr);
    }
    onClose();
  };
  return <section className={styles.layout} aria-label={t.title}>
    <OglField name={t.alignment}>
      <select value={alignment} onChange={(e) => setAlignment(e.currentTarget.value)}>
        {!target.alignment && <option value="">{t.mixed}</option>}
        {PARAGRAPH_ALIGNMENTS.map((a) => <option value={a} key={a}>{t[a]}</option>)}
      </select>
    </OglField>
    <OglField name={t.indent}>
      <select value={indent} onChange={(e) => setIndent(e.currentTarget.value)}>
        {!target.indent && <option value="">{t.mixed}</option>}
        {indents.map((i) => <option value={i} key={i}>{i === 0 ? t.none : i}</option>)}
      </select>
    </OglField>
    <OglField name={t.definition}>
      <select value={definition} onChange={(e) => setDefinition(e.currentTarget.value)}>
        {!target.definition && <option value="">{t.mixed}</option>}
        <option value={NONE}>{t.noDefinition}</option>
        {PARAGRAPH_DEFINITIONS.map((kind) => <option value={kind} key={kind}>{t[kind]}</option>)}
      </select>
    </OglField>
    <Suspense fallback={null}>
      <ParagraphSpacing assignmentId={assignmentId} values={spacing} onChange={(key, value) => setSpacing({ ...spacing, [key]: value })}
        tabs={target.tabs} onTabs={setTabs} />
    </Suspense>
    <fieldset className={styles.pagination}>
      <legend>{t.pagination}</legend>
      {LAYOUT_FLAGS.map((flag) => <label key={flag}>
        <input type="checkbox" checked={flags[flag] === true} ref={(box) => { if (box) box.indeterminate = flags[flag] === null; }}
          onChange={(e) => setFlags({ ...flags, [flag]: e.currentTarget.checked })} />
        {t[flag]}
      </label>)}
    </fieldset>
    <button type="button" className={oglStyles.primary} onClick={apply}
      disabled={stale || tabs === "invalid" || (alignment === target.alignment && indent === target.indent && definition === target.definition && LAYOUT_FLAGS.every((flag) => flags[flag] === target.flags[flag]) && !spaced.length && (tabs === "same" || sameValue(tabs, target.tabs)))}>{t.apply}</button>
    {stale && <span role="alert">{t.changed}</span>}
  </section>;
}
