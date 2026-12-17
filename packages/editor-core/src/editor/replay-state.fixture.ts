// Use the same ProseMirror instance as the schema and recorder, even when
// the client and the workspace have separate dependency installations.
export { getSchema } from "@tiptap/core";
export type { Node as PmNode, Schema } from "@tiptap/pm/model";
export { EditorState, type Transaction } from "@tiptap/pm/state";
