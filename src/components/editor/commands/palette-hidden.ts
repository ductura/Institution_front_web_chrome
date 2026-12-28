/**
 * ED-KRUG-01: the commands of "Svi alati" and the palette that delete, move or write over what is selected. They are off
 * while the cursor was in a cell, a title or another field when the list opened (text-focus.ts), as the ring is: the
 * selection they would act on is one the student left elsewhere in the text.
 */
import type { Editor } from "@tiptap/react";

import { blockInUse, objectInUse, selectionInUse } from "../../../../packages/app/src/host/editor/text-focus";
import { editorCommandsHr as text } from "./messages.hr";

/** They take away, move or rewrite the selected text, or what stands at the cursor. */
export const ON_SELECTION: ReadonlySet<string> = new Set(["cut", "stash", "toFootnote", "toQuote", "toTable", "sortBlocksUp", "sortBlocksDown", "caseUp", "caseLow", "caseFirst",
  "sample:transform", "sample:sentenceUp", "sample:sentenceDown", "quoteBack", "removeCite", "variantKeep"]);
/** They act on whole blocks: from a cell on its table (ED-POB-81), from a title on the picked block it belongs to. */
export const ON_BLOCK: ReadonlySet<string> = new Set(["moveParagraphUp", "moveParagraphDown", "duplicateBlock", "removeBlock", "convert", "tableToText"]);
/** They put something in place of the selection; with none they only add. */
export const OVER_SELECTION: ReadonlySet<string> = new Set(["hole", "sourceHole", "specialChar", "phrase", "footnote", "xref", "table", "image", "math", "inline", "chem", "code"]);

/** The sample's twin of one of these has the same name after "sample:". */
const writesOver = (id: string) => OVER_SELECTION.has(id.replace(/^sample:/u, "")) || id.startsWith("source:");

/** `actions` with those off that would change a selection the student does not see; the hint says why (tool-line.ts). */
export function withoutHidden<T extends { id: string; hint?: string; disabled?: boolean; searchOnly?: boolean }>(editor: Editor, actions: readonly T[]): T[] {
  if (selectionInUse(editor)) return [...actions];
  const { selection } = editor.state;
  const block = blockInUse(editor);
  const object = objectInUse(editor);
  const hidden = ({ id }: T) => ON_SELECTION.has(id) || (ON_BLOCK.has(id) && !block) || (id === "removeObject" && !object)
    || (!selection.empty && writesOver(id));
  return actions.map((action) => (hidden(action) && !action.disabled
    ? { ...action, disabled: true, hint: action.searchOnly ? action.hint : text.sample.cursorParagraph } : action));
}
