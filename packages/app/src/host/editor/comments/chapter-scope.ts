// ED-97 (prototype right.js ctx: ch, a, b): the chapter the cursor is in, a level 2 heading up to the next one.
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";

import { useEditorRead } from "../../../../../../src/components/editor/use-editor-read.ts";
import type { ChapterScope } from "./CommentsPanel";

const same = (a: ChapterScope, b: ChapterScope) => a === b || (a !== null && b !== null && a.title === b.title && a.from === b.from && a.to === b.to);

const chapterOf = (editor: Editor): ChapterScope => chapterAt(editor.state.doc, editor.state.selection.from);

/**
 * The chapter under the cursor, kept as the text and the cursor move: a move of the cursor at once, a change of the
 * text once typing pauses, since the chapter's end moves with every letter (Daniel 7. 12.: letters lagged).
 */
export function useChapterScope(editor: Editor | null): ChapterScope {
  return useEditorRead(editor, chapterOf, null, same);
}

/** STUD-4: the text of the level 1 or 2 heading a position lies under; null before the first heading. */
export function chapterNameAt(doc: PmNode, pos: number): string | null {
  let name: string | null = null;
  doc.forEach((node, offset) => {
    if (offset <= pos && node.type.name === "heading" && Number(node.attrs.level) <= 2) name = node.textContent.trim() || name;
  });
  return name;
}

export function chapterAt(doc: PmNode, pos: number): ChapterScope {
  const heads: { from: number; title: string }[] = [];
  doc.forEach((node, offset) => {
    if (node.type.name === "heading" && node.attrs.level === 2) heads.push({ from: offset, title: `${heads.length + 1}. ${node.textContent.trim()}` });
  });
  for (let i = heads.length - 1; i >= 0; i -= 1) {
    const head = heads[i]!;
    if (pos >= head.from) return { title: head.title, from: head.from, to: heads[i + 1]?.from ?? doc.content.size };
  }
  return null;
}
