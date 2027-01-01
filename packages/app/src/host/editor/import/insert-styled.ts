import type { Content, Editor } from "@tiptap/core";
import type { DocxReview, ImportBlock } from "@/client/import";
import { paragraphStylesOf } from "../../../../../editor-core/src/editor/paragraph-styles";
import { insertImported } from "./insert-imported";
import { styledContent } from "./word-styles";

/** ED-POB-117: the confirmed import with the paragraph styles of the file; a work that cannot hold styles gets the text alone. */
export function insertStyled(
  editor: Editor, text: { content: readonly { type: string; attrs?: object }[]; sources?: readonly Record<string, unknown>[] },
  blocks: readonly ImportBlock[], review: DocxReview["content"] | undefined,
): boolean {
  const own = editor.state.doc.attrs?.paragraphStyles === undefined ? undefined : paragraphStylesOf(editor.state.doc);
  const styled = styledContent(text.content, blocks, review, own);
  return insertImported(editor, styled.content as Content, text.sources, styled.paragraphStyles);
}
