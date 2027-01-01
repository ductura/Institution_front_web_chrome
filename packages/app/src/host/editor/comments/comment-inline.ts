// IDE-T1: in the reading view on a phone every open comment stands as a card under its paragraph, with no side
// panel. The cards are widget decorations after the top level block, so the text and its record stay as they are.
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import styles from "./comments.module.css";
import { commentsHr as t } from "./messages.hr";
import type { Comment } from "./model";

/** The same width at which the sheet reflows to the screen (ED-STUD-MOBITEL-PRIJELOM). */
export const INLINE_MAX_WIDTH = 640;

export const inlineCommentKey = new PluginKey<DecorationSet>("inlineComments");

export const inlineCommentPlugin = () => new Plugin<DecorationSet>({
  key: inlineCommentKey,
  state: {
    init: () => DecorationSet.empty,
    apply: (tr, set) => (tr.getMeta(inlineCommentKey) as DecorationSet | undefined) ?? set.map(tr.mapping, tr.doc),
  },
  props: { decorations(state) { return inlineCommentKey.getState(state); } },
});

function line(tag: "p" | "b", text: string, className?: string): HTMLElement {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  return el;
}

function card(c: Comment, onReply: (id: string) => void): HTMLElement {
  const box = document.createElement("aside");
  box.className = styles.inline ?? "";
  box.contentEditable = "false";
  box.dataset.inlineComment = c.id;
  box.setAttribute("aria-label", t.card.labelBy(t.card.who[c.role]));
  const head = document.createElement("div");
  head.className = styles.inlineHead ?? "";
  head.append(line("b", t.card.who[c.role]));
  if (c.kind) head.append(line("p", t.kinds[c.kind]));
  box.append(head, line("p", c.text));
  for (const reply of c.replies.slice(-2)) {
    const row = line("p", "", styles.inlineReplyText);
    row.append(line("b", t.card.who[reply.role]), ` ${reply.text}`);
    box.append(row);
  }
  if (c.replies.length > 2) box.append(line("p", t.card.earlier(c.replies.length - 2)));
  const button = document.createElement("button");
  button.type = "button";
  button.className = styles.inlineReply ?? "";
  button.textContent = t.reply;
  button.addEventListener("click", () => onReply(c.id));
  box.append(button);
  return box;
}

/** One card per comment, after the top level block its place ends in, in the order of the text. */
export function inlineCards(doc: PmNode, comments: readonly Comment[], onReply: (id: string) => void): DecorationSet {
  return DecorationSet.create(doc, comments.map((c, i) => {
    const end = doc.resolve(Math.min(c.place.to, doc.content.size));
    const pos = end.depth > 0 ? end.after(1) : end.pos;
    return Decoration.widget(pos, () => card(c, onReply), {
      // The order of the comments among those under the same block.
      side: -comments.length + i,
      key: `${c.id}:${c.text.length}:${c.replies.length}`,
      ignoreSelection: true,
      stopEvent: () => true,
    });
  }));
}
