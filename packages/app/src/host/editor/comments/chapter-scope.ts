import type { Editor } from "@tiptap/core";

import { chapterAt } from "../../../../../../src/components/editor/chapter-at.ts";
import { useEditorRead } from "../../../../../../src/components/editor/use-editor-read.ts";
import type { ChapterScope } from "./CommentsPanel";

export { chapterAt, chapterNameAt } from "../../../../../../src/components/editor/chapter-at.ts";

const same = (a: ChapterScope, b: ChapterScope) => a === b || (a !== null && b !== null && a.title === b.title && a.from === b.from && a.to === b.to);

const chapterOf = (editor: Editor): ChapterScope => chapterAt(editor.state.doc, editor.state.selection.from);

/**
 * The chapter under the cursor, kept as the text and the cursor move: a move of the cursor at once, a change of the
 * text once typing pauses, since the chapter's end moves with every letter (Daniel 7. 12.: letters lagged).
 */
export function useChapterScope(editor: Editor | null): ChapterScope {
  return useEditorRead(editor, chapterOf, null, same);
}
