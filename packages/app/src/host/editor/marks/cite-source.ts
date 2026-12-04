// ED-132 (prototype text2.js `t2Bib`, `t2Cont`): a click on a citation linked to a source says how the
// source will stand in the bibliography and offers "Pokaži u literaturi" (opens Literatura and brings
// the entry of that source into view) and "Nastavi pisati". Only the client: the entry is read from
// the work's own sources, nothing is sent or stored.
import type { Node as PmNode } from "@tiptap/pm/model";
import type { EditorState, Transaction } from "@tiptap/pm/state";

import { validCitationVia } from "@/components/editor/citations/citation-document";

import { requestPanel } from "../../../../../../src/components/editor/layout-prefs/open-panel.ts";
import { listedSources } from "../sources-mention/mention-model";
import { LEVEL, type Place } from "./marks-model";
import { marksHr as t } from "./messages.hr";

/** `via` is the "Citirano prema" of the citation (empty when none); `canVia` is false where the work's schema has no such attribute. */
export type CitePick = { readonly place: Place; readonly sourceId: string; readonly entry: string; readonly via: string; readonly canVia: boolean };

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
    const via = typeof node.attrs.via === "string" ? node.attrs.via : "";
    return { place: { kind: "cite", level: LEVEL.cite, name: t.actions.citeTitle, from: at, to: at + node.nodeSize }, sourceId, entry, via, canVia: "via" in (node.type.spec.attrs ?? {}) };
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

/**
 * ED-CIJELI (prototype sources2.js s2Via): sets or clears the "Citirano prema" of the citation at `pos`. Null when there
 * is no citation there, the schema keeps no `via`, or the text is not allowed; an empty text removes it.
 */
export function setCitationVia(state: EditorState, pos: number, via: string): Transaction | null {
  const node = state.doc.nodeAt(pos);
  const value = via.trim();
  if (!node || node.type.name !== "citation" || !("via" in (node.type.spec.attrs ?? {})) || !validCitationVia(value)) return null;
  return state.tr.setNodeMarkup(pos, null, { ...node.attrs, via: value === "" ? null : value });
}

/**
 * The citation's own label without its brackets and without an earlier "cit. prema" (prototype `citeInner`), read from
 * the label the citation shows (`data-cite-label`); "izvor" when none is drawn.
 */
export function citeInner(label: string, via: string): string {
  let inner = label.replace(/^(?:\(|; )/u, "").replace(/\)$/u, "");
  if (via !== "" && inner.startsWith(`${via}, cit. prema `)) inner = inner.slice(via.length + ", cit. prema ".length);
  return inner === "" ? "izvor" : inner;
}