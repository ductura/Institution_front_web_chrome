// ED-POB-72: what was added and removed since the latest submission, drawn in the text itself. Decorations only:
// the document, what is saved and undo history stay as they are.
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import { wordDiff } from "../../shared/text-diff/word-diff";
import { readSubmittedBaseline } from "./next-submitted-change";
import styles from "./SubmittedChangesInline.module.css";

interface Shown { readonly baseline: PmNode; readonly decorations: DecorationSet }

const key = new PluginKey<Shown | null>("submittedChangesInline");

interface Block { readonly node: PmNode; readonly pos: number; readonly id: string | null; readonly text: string }

/** One character stands for one position, so a diff offset is also a place in the paragraph. */
const textOf = (node: PmNode) => node.textBetween(0, node.content.size, undefined, "\uFFFC");

function textblocks(doc: PmNode): Block[] {
  const found: Block[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const id: unknown = node.attrs.nodeId;
    found.push({ node, pos, id: typeof id === "string" ? id : null, text: textOf(node) });
    return false;
  });
  return found;
}

function removedText(text: string, tag: "del" | "div") {
  return () => {
    const element = document.createElement(tag);
    const del = tag === "del" ? element : element.appendChild(document.createElement("del"));
    del.textContent = text.replaceAll("\uFFFC", "▫");
    del.className = styles.removed!;
    element.contentEditable = "false";
    element.setAttribute("data-submitted-removed", "");
    return element;
  };
}

const added = (from: number, to: number) =>
  Decoration.inline(from, to, { nodeName: "ins", class: styles.added! });

/** Paragraphs keep their id while typing, so unchanged ones are compared once per baseline. */
const compared = new WeakMap<PmNode, { readonly before: string; readonly parts: ReturnType<typeof wordDiff> }>();

function partsOf(node: PmNode, before: string, after: string) {
  const cached = compared.get(node);
  if (cached && cached.before === before) return cached.parts;
  const parts = wordDiff(before, after);
  compared.set(node, { before, parts });
  return parts;
}

export function inlineChanges(baseline: PmNode, doc: PmNode): DecorationSet {
  const old = textblocks(baseline);
  const current = textblocks(doc);
  const ids = new Set(current.map((block) => block.id));
  const byId = new Map(old.flatMap((block) => (block.id === null ? [] : [[block.id, block] as const])));
  const unpaired = old.filter((block) => block.id === null || !ids.has(block.id));
  // A paragraph that only got a new id (cut and pasted) is not a change.
  const pairs = current.map((block) => {
    const paired = block.id === null ? undefined : byId.get(block.id);
    if (paired) return paired;
    const same = unpaired.findIndex((other) => other.text === block.text);
    return same === -1 ? undefined : unpaired.splice(same, 1)[0];
  });
  const decorations: Decoration[] = [];
  current.forEach((block, index) => {
    const start = block.pos + 1;
    const before = pairs[index]?.text ?? "";
    if (before === block.text) return;
    // Too long to compare word by word: the whole old text goes, the whole new one comes.
    const parts = partsOf(block.node, before, block.text) ?? [
      { kind: "removed" as const, text: before }, { kind: "added" as const, text: block.text },
    ];
    let at = start;
    for (const part of parts) {
      if (part.kind === "removed") {
        if (part.text) decorations.push(Decoration.widget(at, removedText(part.text, "del"), { side: -1, key: `del:${part.text}` }));
        continue;
      }
      if (part.kind === "added" && part.text) decorations.push(added(at, at + part.text.length));
      at += part.text.length;
    }
  });
  // A removed paragraph stands before the first paragraph that followed it and is still here.
  const places = new Map(pairs.flatMap((pair, index) => (pair ? [[pair, current[index]!.pos] as const] : [])));
  let next = doc.content.size;
  for (let index = old.length - 1; index >= 0; index -= 1) {
    const block = old[index]!;
    const place = places.get(block);
    if (place !== undefined) next = place;
    else if (block.text.trim() && unpaired.includes(block)) {
      decorations.push(Decoration.widget(next, removedText(block.text, "div"), { side: index - old.length, key: `gone:${block.text}` }));
    }
  }
  return DecorationSet.create(doc, decorations);
}

function inlinePlugin() {
  return new Plugin<Shown | null>({
    key,
    state: {
      init: () => null,
      apply(tr, previous) {
        const baseline = tr.getMeta(key) as PmNode | null | undefined;
        if (baseline === null) return null;
        const source = baseline ?? previous?.baseline;
        if (!source) return null;
        if (!baseline && !tr.docChanged) return previous;
        return { baseline: source, decorations: inlineChanges(source, tr.doc) };
      },
    },
    props: { decorations: (state) => key.getState(state)?.decorations },
  });
}

const show = (editor: Editor, baseline: PmNode | null) =>
  editor.view.dispatch(editor.state.tr.setMeta(key, baseline).setMeta("addToHistory", false));

export const inlineChangesShown = (editor: Editor) => Boolean(key.getState(editor.state));

export function hideInlineChanges(editor: Editor): void {
  if (!editor.isDestroyed && inlineChangesShown(editor)) show(editor, null);
}

/** Returns what to tell the student when there is nothing to compare with. */
export async function showInlineChanges(editor: Editor, documentId: string): Promise<string | null> {
  const found = await readSubmittedBaseline(editor, documentId);
  if (!found || editor.isDestroyed) return null;
  if (found.kind === "notice") return found.message;
  // A hidden comparison holds no state, so ask the plugin list whether it is already there.
  if (!editor.state.plugins.some((plugin) => plugin.spec.key === key)) editor.registerPlugin(inlinePlugin());
  show(editor, found.doc);
  return null;
}
