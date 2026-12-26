import type { Editor } from "@tiptap/core";

import { sentenceSpans } from "../../../../packages/editor-core/src/outline/sentence-move";
import type { ToolCommand } from "./all-tools-logic";
import { toolKey } from "./tool-key";

/** SVI-ALATI B: offer only missing, insertable annotations for the sentence under the caret. */
export function sentenceTools(editor: Editor | null, commands: readonly ToolCommand[]): string[] {
  if (!editor || editor.isDestroyed || !editor.isEditable) return [];
  const { $from, empty } = editor.state.selection;
  const block = $from.parent;
  if (!empty || !["paragraph", "quote", "bulletItem", "orderedItem"].includes(block.type.name)) return [];

  // The same projection and UTF-16 boundaries as moving a sentence. A note immediately
  // after a full stop belongs to the preceding sentence, and occupies one position.
  const text = block.textBetween(0, block.content.size, undefined, "\uFFFC");
  const sentence = sentenceSpans(text).find(({ from, to }) => from <= $from.parentOffset && $from.parentOffset <= to);
  if (!sentence || !/[\p{L}\p{N}]/u.test(text.slice(sentence.from, sentence.to))) return [];
  const present = new Set<string>();
  block.nodesBetween(sentence.from, sentence.to, node => { present.add(node.type.name); });

  const available = commands.filter(command => !command.disabled && !command.searchOnly);
  const ids: string[] = [];
  for (const [id, atom] of [["cite", "citation"], ["footnote", "footnote"]] as const) {
    const type = editor.schema.nodes[atom];
    if (present.has(atom) || !type || !block.canReplaceWith($from.index(), $from.index(), type)) continue;
    const command = available.find(c => c.id === id) ?? available.find(c => toolKey(c.id) === id);
    if (command) ids.push(command.id);
  }
  return ids;
}
