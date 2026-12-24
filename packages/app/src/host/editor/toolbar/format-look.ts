// ED-POB-100: "Prenesi oblikovanje" takes the look of one place and gives it to another. Only the look travels: the
// character formatting of CLEAN_MARKS (never link, lang, paste or imported, which carry the work's evidence and meaning)
// and, from a whole paragraph, its style, alignment and indent. The work's title is neither a source nor a target.
import type { Mark, MarkType, Node as PMNode, Schema } from "@tiptap/pm/model";
import { TextSelection, type EditorState, type Transaction } from "@tiptap/pm/state";

import { CLEAN_MARKS } from "../../../../../../src/components/editor/commands/palette-sample-c";

type BlockLook = { heading: 2 | 3 | null; align: unknown; indent: unknown };
export type Look = {
  marks: readonly Mark[];
  /** The paragraph's look; null when only a part of a paragraph was taken, or a list item, a quote or the title. */
  block: BlockLook | null;
};

const lookTypes = (schema: Schema): MarkType[] => CLEAN_MARKS.flatMap((name) => schema.marks[name] ?? []);

/** The look of a paragraph or of a heading of a chapter; null for every other block. */
function blockLook(node: PMNode): BlockLook | null {
  if (node.type.name === "paragraph") return { heading: null, align: node.attrs.align ?? null, indent: node.attrs.indent ?? 0 };
  const level: unknown = node.type.name === "heading" ? node.attrs.level : null;
  return level === 2 || level === 3 ? { heading: level, align: null, indent: 0 } : null;
}

/** The text blocks the range touches, with the part of each that is in it. */
function textBlocks(doc: PMNode, from: number, to: number) {
  const found: { node: PMNode; pos: number; from: number; to: number; whole: boolean }[] = [];
  doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock) return true;
    const start = pos + 1;
    const end = start + node.content.size;
    const part = { from: Math.max(from, start), to: Math.min(to, end) };
    // A selection dragged to the start of the next paragraph has none of its text.
    if (part.from < part.to || from === to) found.push({ node, pos, ...part, whole: part.from === start && part.to === end });
    return false;
  });
  return found;
}

/** The look at the cursor or at the start of the selected text; null where there is none (a picture, a table). */
export function readLook(state: EditorState): Look | null {
  const { selection, doc, schema } = state;
  if (!(selection instanceof TextSelection)) return null;
  const { from, to, empty, $from } = selection;
  const types = lookTypes(schema);
  let marks: readonly Mark[] = state.storedMarks ?? $from.marks();
  let whole = empty;
  if (!empty) {
    const [first] = textBlocks(doc, from, to);
    if (!first) return null;
    whole = first.whole;
    marks = doc.resolve(first.from).nodeAfter?.marks ?? [];
  }
  const block = whole ? blockLook(doc.resolve(from).parent) : null;
  return { marks: marks.filter((mark) => types.includes(mark.type)), block };
}

/** The word the cursor stands in or beside, as a range of its paragraph; the cursor alone when there is none. */
function wordAt(state: EditorState): { from: number; to: number } {
  const { $from, from } = state.selection;
  const at = $from.parentOffset;
  // Every character that is not text (a formula, a footnote) counts as one place, so the offsets stay right.
  const text = $from.parent.textBetween(0, $from.parent.content.size, undefined, "\ufffc");
  const before = /[\p{L}\p{M}\p{N}]*$/u.exec(text.slice(0, at))?.[0].length ?? 0;
  const after = /^[\p{L}\p{M}\p{N}]*/u.exec(text.slice(at))?.[0].length ?? 0;
  return { from: from - before, to: from + after };
}

/** Whether the style changes the paragraph and loses nothing: its content fits, and it is no version of a paragraph. */
function takesStyle(node: PMNode, look: BlockLook, schema: Schema): boolean {
  const own = blockLook(node);
  if (!own) return false;
  if (own.heading === look.heading) return own.align !== look.align || own.indent !== look.indent;
  const type = look.heading === null ? schema.nodes.paragraph : schema.nodes.heading;
  return !node.attrs.variantGroup && !!type?.contentMatch.matchFragment(node.content)?.validEnd;
}

/**
 * Gives the look to the selection, or at a cursor to the word there and, for a look taken from a whole paragraph, to its
 * paragraph. One transaction, so one Ctrl+Z; null when there is nothing to change.
 */
export function applyLook(state: EditorState, look: Look): Transaction | null {
  const { selection, schema, doc, tr } = state;
  if (!(selection instanceof TextSelection)) return null;
  const { empty } = selection;
  const range = empty ? wordAt(state) : { from: selection.from, to: selection.to };
  for (const part of textBlocks(doc, range.from, range.to)) {
    const { block } = look;
    if (block && (empty || part.whole) && takesStyle(part.node, block, schema)) {
      // The paragraph stays the same one: its id and its version group go with it, and a type takes only the attributes it has.
      const { nodeId, variantGroup } = part.node.attrs;
      const type = block.heading === null ? schema.nodes.paragraph! : schema.nodes.heading!;
      tr.setBlockType(part.pos + 1, part.pos + 1 + part.node.content.size, type,
        { nodeId, variantGroup, align: block.align, indent: block.indent, level: block.heading });
    }
    if (part.from === part.to) continue;
    for (const mark of lookTypes(schema)) if (!look.marks.some((m) => m.type === mark)) tr.removeMark(part.from, part.to, mark);
    for (const mark of look.marks) tr.addMark(part.from, part.to, mark);
  }
  return tr.docChanged ? tr : null;
}
