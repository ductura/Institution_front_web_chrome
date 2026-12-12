// ED-LIST-ZAGLAVLJE: the number of each top-level chapter in the margin of the sheet. The number is the one
// `numberedHeadings` already derives (never text in the document); this plugin only adds two attributes to the
// heading node: `data-margin-number` ("01") and, for the chapter the caret is in, `data-chapter-active`.
// The look is prototype-look.css (a pseudo-element in the sheet's padding above 640 px; on a phone the inline
// number of globals.css stays, so nothing is drawn twice).
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import { numberedHeadings } from "../../../../../editor-core/src/editor/chapter-numbers.ts";

export const CHAPTER_MARGIN_KEY = new PluginKey<DecorationSet>("ductura-chapter-margin");

export type MarginChapter = { readonly pos: number; readonly end: number; readonly label: string; readonly active: boolean };

/** "1" becomes "01"; a label the numbering gives in another form is kept as it is. */
export const marginLabel = (number: string) => (/^\d+$/.test(number) ? number.padStart(2, "0") : number);

/**
 * The top-level chapters (a number without a dot: the work's shallowest heading level) with their margin label.
 * The active one is the last of them that starts at or before `caret`; none while the caret is above the first.
 */
export function marginChapters(doc: PmNode, caret: number): MarginChapter[] {
  const top = numberedHeadings(doc).filter((heading) => !heading.number.includes("."));
  let active = -1;
  top.forEach((heading, i) => { if (heading.pos <= caret) active = i; });
  return top.map((heading, i) => ({
    pos: heading.pos,
    end: heading.pos + doc.nodeAt(heading.pos)!.nodeSize,
    label: marginLabel(heading.number),
    active: i === active,
  }));
}

function decorate(state: EditorState): DecorationSet {
  return DecorationSet.create(state.doc, marginChapters(state.doc, state.selection.from).map((c) =>
    Decoration.node(c.pos, c.end, { "data-margin-number": c.label, ...(c.active ? { "data-chapter-active": "" } : {}) })));
}

export function chapterMarginPlugin(): Plugin<DecorationSet> {
  return new Plugin<DecorationSet>({
    key: CHAPTER_MARGIN_KEY,
    state: {
      init: (_config, state) => decorate(state),
      apply: (tr, previous, _old, state) => (tr.docChanged || tr.selectionSet ? decorate(state) : previous),
    },
    props: { decorations: (state) => CHAPTER_MARGIN_KEY.getState(state) },
  });
}
