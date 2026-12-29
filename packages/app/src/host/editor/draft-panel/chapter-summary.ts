import type { Node as PmNode } from "@tiptap/pm/model";
import type { Transaction } from "@tiptap/pm/state";

import { afterTyping } from "@/components/editor/use-editor-read";
import { changesPlainTextOnly } from "@/editor/text-only-edit";
import type { TocEditor } from "../../../../../editor-core/src/outline/index.ts";

const sentences = typeof Intl.Segmenter === "function" ? new Intl.Segmenter("hr", { granularity: "sentence" }) : null;
const LIMIT = 160;

function excerpt(node: PmNode) {
  // Keep words on opposite sides of an inline object separate. Never read the object's attributes.
  const text = node.textBetween(0, node.content.size, " ", " ").trim().replace(/\s+/gu, " ");
  const first = sentences?.segment(text)[Symbol.iterator]().next().value?.segment.trim()
    ?? text.split(/(?<=[.!?…])\s/u, 1)[0]!;
  const letters = Array.from(first.slice(0, LIMIT * 2 + 1));
  if (letters.length <= LIMIT) return first;
  const prefix = letters.slice(0, LIMIT).join("");
  const space = prefix.lastIndexOf(" ");
  return (space > LIMIT / 2 ? prefix.slice(0, space) : prefix) + "…";
}

/** One entry per heading, in TOC order. A parent without its own prose never borrows a child's opening. */
export function chapterExcerpts(doc: PmNode, cache = new WeakMap<PmNode, string>()): string[] {
  const lines: string[] = [];
  doc.forEach(node => {
    if (node.type.name === "heading") {
      lines.push("");
    } else if (node.type.name === "paragraph" && lines.at(-1) === "") {
      const line = cache.get(node) ?? excerpt(node);
      cache.set(node, line);
      lines[lines.length - 1] = line;
    }
  });
  return lines;
}

export const EMPTY_EXCERPTS: readonly string[] = [];

export function excerptStore(editor: TocEditor | null) {
  const cache = new WeakMap<PmNode, string>();
  let doc = editor?.state?.doc;
  let lines = doc ? chapterExcerpts(doc, cache) : EMPTY_EXCERPTS;
  return {
    snapshot: () => lines,
    subscribe(notify: () => void) {
      if (!editor?.state || editor.isDestroyed) return () => {};
      const refresh = () => {
        if (editor.isDestroyed || doc === editor.state.doc) return;
        doc = editor.state.doc;
        const next = chapterExcerpts(doc, cache);
        if (lines.length === next.length && next.every((line, i) => line === lines[i])) return;
        lines = next;
        notify();
      };
      const reads = afterTyping(refresh);
      const change = ({ transaction }: { transaction: Transaction }) => {
        if (!transaction.docChanged) return;
        // A move, split or undo must stay in step with the TOC. Ordinary typing can wait.
        if (changesPlainTextOnly(transaction)) reads.textChanged();
        else reads.now();
      };
      editor.on("transaction", change);
      refresh();
      return () => { editor.off("transaction", change); reads.cancel(); };
    },
  };
}
