// ED-132 (prototype text2.js `t2Bib`, `t2Cont`): a click on a citation linked to a source says how the
// source will stand in the bibliography and offers "Pokaži u literaturi" (opens Literatura and brings
// the entry of that source into view) and "Nastavi pisati". Only the client: the entry is read from
// the work's own sources, nothing is sent or stored.
import type { Node as PmNode } from "@tiptap/pm/model";

import { requestPanel } from "../../../../../../src/components/editor/layout-prefs/open-panel.ts";
import { listedSources } from "../sources-mention/mention-model";
import { LEVEL, type Place } from "./marks-model";
import { marksHr as t } from "./messages.hr";

export type CitePick = { readonly place: Place; readonly sourceId: string; readonly entry: string };

/** The attribute of a row of the Literatura list that holds its entry. */
export const ENTRY_ATTR = "data-literature-entry";
/** How long the entry stays marked after the jump (prototype: 1.6 s). */
const FLASH_MS = 1600;
/** The panel opens on its own frame; the row is looked for at most this many frames. */
const TRIES = 20;

/**
 * The linked citation at a click, from the positions `posAtCoords` gives (`inside` first): one that
 * points at a source of the work, with that source's entry. Null for anything else.
 */
export function linkedCiteAt(doc: PmNode, hit: { pos: number; inside: number }): CitePick | null {
  for (const at of [hit.inside, hit.pos, hit.pos - 1]) {
    if (at < 0 || at >= doc.content.size) continue;
    const node = doc.nodeAt(at);
    if (!node || node.type.name !== "citation") continue;
    const sourceId = node.attrs.sourceId;
    if (typeof sourceId !== "string" || sourceId === "") return null;
    const entry = listedSources(doc.toJSON()).find((s) => s.id === sourceId)?.entry;
    if (!entry) return null;
    return { place: { kind: "cite", level: LEVEL.cite, name: t.actions.citeTitle, from: at, to: at + node.nodeSize }, sourceId, entry };
  }
  return null;
}

/** The row of the Literatura list that shows `entry`, if it is drawn. */
export function entryRow(entry: string, root: ParentNode = document): HTMLElement | null {
  return [...root.querySelectorAll<HTMLElement>(`[${ENTRY_ATTR}]`)].find((el) => el.getAttribute(ENTRY_ATTR) === entry) ?? null;
}

/**
 * "Pokaži u literaturi": opens the Literatura group and, once its list is drawn, brings the row of
 * `entry` to the middle and marks it for a moment. Nothing happens when the row is not drawn (a
 * search in the list hides it).
 */
export function showInLiterature(entry: string, root: Document = document): void {
  requestPanel("sources", root);
  let left = TRIES;
  const look = () => {
    const row = entryRow(entry, root);
    if (!row) { if (--left > 0) requestAnimationFrame(look); return; }
    row.scrollIntoView({ block: "center" });
    row.setAttribute("data-flash", "");
    setTimeout(() => row.removeAttribute("data-flash"), FLASH_MS);
  };
  requestAnimationFrame(look);
}
