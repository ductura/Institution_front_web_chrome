/**
 * ED-POB-99: a tool beside the sheet asks where a piece of its text came from, before it makes something that keeps no
 * ranges of origin. The sheet's owner names the reporter; without one the answer is "unknown", never "typed".
 */
import type { Editor } from "@tiptap/core";

import type { OriginReporter } from "./origin-reporter";
import type { TextOrigin } from "./origin-tracker";

type Source = Pick<OriginReporter, "originIn">;
/** null: a sheet whose text is not recorded, so there is no origin to lose. */
const sources = new WeakMap<Editor, Source | null>();

/** Names the sheet's record of origin; returns the way to take it back. */
export function provideOrigins(editor: Editor, source: Source | null): () => void {
  sources.set(editor, source);
  return () => { if (sources.get(editor) === source) sources.delete(editor); };
}

export function originOfText(editor: Editor, from: number, to: number): TextOrigin {
  const source = sources.get(editor);
  if (source === undefined) return "unknown";
  return source === null ? "typed" : source.originIn(editor.state.doc, from, to);
}
