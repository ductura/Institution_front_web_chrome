// ED-POB-156: which list the student works with and which block of the text each item points to. Kept in this
// browser only, per work; a block is told apart by its id, so a link follows its paragraph through edits.
import type { Node as PmNode } from "@tiptap/pm/model";

import { NODE_ID_ATTRIBUTE } from "../../../../../../editor-core/src/editor/interop.ts";
import { LIST_KEYS, LISTS, type ListKey } from "./lists";

export type Checklist = { readonly list: ListKey; readonly links: Readonly<Record<string, string>> };
export const EMPTY_CHECKLIST: Checklist = { list: "consort", links: {} };

export const itemKey = (list: ListKey, index: number) => `${list}.${index + 1}`;

/** Anything malformed is dropped; a broken store never breaks the panel. */
export function parseChecklist(raw: unknown): Checklist {
  const value = (raw ?? {}) as { list?: unknown; links?: Record<string, unknown> };
  const list = LIST_KEYS.find((k) => k === value.list) ?? EMPTY_CHECKLIST.list;
  const links: Record<string, string> = {};
  for (const key of LIST_KEYS) {
    LISTS[key].items.forEach((_, i) => {
      const block = value.links?.[itemKey(key, i)];
      if (typeof block === "string" && block) links[itemKey(key, i)] = block;
    });
  }
  return { list, links };
}

export type Place = { readonly block: string; readonly pos: number; readonly label: string };
const LABEL = 48;
const blockOf = (node: PmNode): string | null => {
  const id: unknown = node.attrs[NODE_ID_ATTRIBUTE];
  return node.isTextblock && typeof id === "string" && id ? id : null;
};
const placeOf = (node: PmNode, block: string, pos: number): Place => {
  const text = node.textContent.replace(/\s+/g, " ").trim();
  return { block, pos, label: text.length > LABEL ? `${text.slice(0, LABEL - 1).trimEnd()}…` : text };
};

/** Every paragraph and heading of the text by block id, and the one that holds the caret. */
export function readPlaces(doc: PmNode, caret: number): { readonly byId: ReadonlyMap<string, Place>; readonly here: Place | null } {
  const byId = new Map<string, Place>();
  let here: Place | null = null;
  doc.descendants((node, pos) => {
    const block = blockOf(node);
    if (!block) return !node.isTextblock;
    const place = placeOf(node, block, pos);
    byId.set(block, place);
    if (caret > pos && caret < pos + node.nodeSize) here = place;
    return false;
  });
  return { byId, here };
}

/** A link whose paragraph is gone counts as not linked, and is shown as such. */
export function unlinkedCount(value: Checklist, places: ReadonlyMap<string, Place>): number {
  return LISTS[value.list].items.filter((_, i) => !places.has(value.links[itemKey(value.list, i)] ?? "")).length;
}
