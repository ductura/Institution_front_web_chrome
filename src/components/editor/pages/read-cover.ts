// Reading a cover in the masthead must not load the editor's write path into the UI catalogue.
import type { Editor } from "@tiptap/core";
import type { KeptCover } from "./CoverCard";

/** True when the sheet's document node carries a cover, which only the v4 schema has. */
export function sheetHasCover(editor: Pick<Editor, "schema">): boolean {
  const attrs = editor.schema.topNodeType.spec.attrs;
  return attrs !== undefined && Object.hasOwn(attrs, "cover");
}

/** The cover on the sheet, or null: none set, or a sheet without a cover. */
export function readCover(editor: Pick<Editor, "schema" | "state">): KeptCover | null {
  if (!sheetHasCover(editor)) return null;
  const cover = editor.state.doc.attrs.cover as KeptCover | null | undefined;
  return cover ?? null;
}
