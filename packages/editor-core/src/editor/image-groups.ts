// ED-POB-141: consecutive pictures with one group id are one figure, lettered (a), (b), (c) in their
// order (contract v5 §2.28). The sheet, the lists and the references all number from here.
import type { Node as PmNode } from "@tiptap/pm/model";
import { closeHistory } from "@tiptap/pm/history";
import { NodeSelection, Plugin, PluginKey, type EditorState, type Transaction } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

import { MAX_FIGURE_TEXT_CODE_POINTS, type ImageGroup } from "../document/document/schema";
import { isAllowedTrimmedText } from "../document/document/forbidden";
import { captionNumbers } from "./appendix-numbers";
import { rotateBlocks } from "./identity";

export type FigurePicture = {
  readonly pos: number;
  readonly node: PmNode;
  /** Which figure of the work this is; the pictures of a group share it. */
  readonly figure: number;
  /** The number of its caption: 2, or "A2" in an appendix. */
  readonly number: number | string;
  /** Null outside a group. */
  readonly group: ImageGroup | null;
  /** The place in the group, 0 first. */
  readonly index: number;
  readonly last: boolean;
};

const groupOf = (node: PmNode | null | undefined): ImageGroup | null =>
  node?.type.name === "image" && node.attrs.group ? (node.attrs.group as ImageGroup) : null;

export const subLetter = (index: number): string =>
  String.fromCharCode(97 + (index % 26)).repeat(Math.floor(index / 26) + 1);

/** Every picture of the text with its figure number and its place in its group. */
export function figurePictures(doc: PmNode): FigurePicture[] {
  const out: FigurePicture[] = [];
  let figure = 0;
  let previous: PmNode | null = null;
  const count = captionNumbers();
  doc.forEach((node, pos) => {
    if (node.type.name === "heading") count({ type: "heading", ...node.attrs });
    if (node.type.name === "image") {
      const group = groupOf(node);
      const joins = group !== null && groupOf(previous)?.id === group.id;
      const number = joins ? out[out.length - 1]!.number : count({ type: "image" })!.value;
      if (!joins) figure += 1;
      else out[out.length - 1] = { ...out[out.length - 1]!, last: false };
      // The first picture gives the columns and the title.
      out.push({ pos, node, figure, number, group: joins ? out[out.length - 1]!.group : group, index: joins ? out[out.length - 1]!.index + 1 : 0, last: true });
    }
    previous = node;
  });
  return out;
}

/** The pictures of the figure the one at `pos` belongs to. */
export function figureAt(doc: PmNode, pos: number): FigurePicture[] {
  const all = figurePictures(doc);
  const here = all.find((picture) => picture.pos === pos);
  return here ? all.filter((picture) => picture.figure === here.figure) : [];
}

/** Writes the same group on every picture; a picture in a group takes no text beside it. */
function write(tr: Transaction, pictures: readonly { pos: number; node: PmNode }[], group: ImageGroup | null): Transaction {
  // One attribute at a time: replacing the node would give the picture a new id and lose its references.
  for (const { pos, node } of pictures) {
    // The wrap goes first: a picture may never hold both, not even between two steps of the record.
    if (group && "wrap" in node.attrs) tr.setNodeAttribute(pos, "wrap", null);
    tr.setNodeAttribute(pos, "group", group);
  }
  return tr;
}

/** True when a picture stands right after the figure of the one at `pos`. */
export function canJoinNext(doc: PmNode, pos: number): boolean {
  const figure = figureAt(doc, pos);
  const end = figure.at(-1);
  return !!end && doc.nodeAt(end.pos + end.node.nodeSize)?.type.name === "image";
}

/** Makes the figure at `pos` and the one after it one group. */
export function joinNextImage(state: EditorState, pos: number, newId: () => string): Transaction | null {
  if (!canJoinNext(state.doc, pos)) return null;
  const here = figureAt(state.doc, pos);
  const end = here.at(-1)!;
  const next = figureAt(state.doc, end.pos + end.node.nodeSize);
  const group = here[0]!.group ?? next[0]!.group ?? { id: newId(), columns: 2 as const };
  return write(state.tr, [...here, ...next], group);
}

/** Changes the columns or the title of the group at `pos`; null when it cannot be kept. */
export function setImageGroup(state: EditorState, pos: number, change: { columns?: ImageGroup["columns"]; title?: string }): Transaction | null {
  const figure = figureAt(state.doc, pos);
  const group = figure[0]?.group;
  if (!group) return null;
  const title = (change.title ?? group.title ?? "").trim();
  if (title && !isAllowedTrimmedText(title, MAX_FIGURE_TEXT_CODE_POINTS)) return null;
  return write(state.tr, figure, { id: group.id, columns: change.columns ?? group.columns, ...(title ? { title } : {}) });
}

/** Takes the whole group apart. */
export function ungroupImages(state: EditorState, pos: number): Transaction | null {
  const figure = figureAt(state.doc, pos);
  return figure[0]?.group ? write(state.tr, figure, null) : null;
}

/** Swaps a picture with its neighbour in the group; returns its new place with the transaction. */
export function moveInGroup(state: EditorState, pos: number, by: -1 | 1): { tr: Transaction; pos: number } | null {
  const figure = figureAt(state.doc, pos);
  const at = figure.findIndex((picture) => picture.pos === pos);
  const other = figure[at + by];
  if (at < 0 || !other) return null;
  const [first, second] = by === 1 ? [figure[at]!, other] : [other, figure[at]!];
  const tr = rotateBlocks(state, first.pos, second.pos, second.pos + second.node.nodeSize);
  return { tr, pos: by === 1 ? first.pos + second.node.nodeSize : first.pos };
}

/** Puts the picture at `pos` in the place of the one at `target`, both of one group; the others shift by one. */
export function dragInGroup(state: EditorState, pos: number, target: number): { tr: Transaction; pos: number } | null {
  const figure = figureAt(state.doc, pos);
  const from = figure.find((picture) => picture.pos === pos);
  const to = figure.find((picture) => picture.pos === target);
  if (!from?.group || !to || from === to) return null;
  const end = (picture: FigurePicture) => picture.pos + picture.node.nodeSize;
  return to.pos > from.pos
    ? { tr: rotateBlocks(state, from.pos, end(from), end(to)), pos: end(to) - from.node.nodeSize }
    : { tr: rotateBlocks(state, to.pos, from.pos, end(from)), pos: to.pos };
}

const figureCaption = (number: number | string, title: string | undefined) => `Slika ${number}.${title ? ` ${title}` : ""}`;

function decorate(doc: PmNode): DecorationSet {
  const decorations: Decoration[] = [];
  for (const picture of figurePictures(doc)) {
    const { group, pos, node, index, last, number } = picture;
    if (!group) continue;
    decorations.push(Decoration.node(pos, pos + node.nodeSize, { "data-group-columns": String(group.columns), "data-group-letter": subLetter(index) }));
    if (!last) continue;
    const text = figureCaption(number, group.title);
    decorations.push(Decoration.widget(pos + node.nodeSize, () => {
      const caption = document.createElement("div");
      caption.setAttribute("data-group-caption", "");
      caption.textContent = text;
      return caption;
    }, { side: -1, key: `${pos}:${text}` }));
  }
  return DecorationSet.create(doc, decorations);
}

/** Lays the pictures of a group out in its columns and writes the figure's caption under them. */
export function imageGroupsPlugin(): Plugin<DecorationSet> {
  return new Plugin<DecorationSet>({
    key: new PluginKey("imageGroups"),
    state: {
      init: (_config, state) => decorate(state.doc),
      apply: (tr, old) => (tr.docChanged ? decorate(tr.doc) : old),
    },
    props: {
      decorations(state) { return this.getState(state); },
      // A picture dragged onto another of its group changes the order; any other drop stays the editor's own.
      handleDrop(view, event, _slice, moved) {
        // ProseMirror keeps a node dragged while not selected on `dragging`, not in the selection.
        const selection = (view.dragging as { node?: NodeSelection } | null)?.node ?? view.state.selection;
        if (!moved || !view.editable || !(selection instanceof NodeSelection) || selection.node.type.name !== "image") return false;
        const onto = figureAt(view.state.doc, selection.from).find((picture) => view.nodeDOM(picture.pos)?.contains(event.target as Node));
        const dragged = onto && dragInGroup(view.state, selection.from, onto.pos);
        if (!dragged) return false;
        event.preventDefault();
        view.dispatch(closeHistory(dragged.tr).setSelection(NodeSelection.create(dragged.tr.doc, dragged.pos)));
        return true;
      },
    },
  });
}
