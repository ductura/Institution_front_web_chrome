// ED-104 (prototype text2.js holePop, t2Link, t2HSrc; INVENTAR-editor 1460-1464): a "Za provjeru" mark that asks for
// a source ([izvor…], [citat…], [stranica…]) offers the work's sources, and choosing one turns the mark into a
// citation in its place. Any other mark can say "Zapravo treba izvor", which writes "[izvor]" in its place.
import type { Node as PmNode } from "@tiptap/pm/model";
import type { Editor } from "@tiptap/core";

import { citationRange, insertCitation } from "@/components/editor/citations/citation-document";
import { appChange } from "@/components/editor/origin/origin-tracker";
import { documentSources } from "@/components/editor/sources/proofs/proof-sources";
import { chapterSourceIds } from "../sources-mention/chapter-sources";
import type { Place } from "./marks-model";

const ASKS_SOURCE = /^\[(?:izvor|citat|stranica)/iu;

/** Whether the hole at `place` asks for a source rather than for something to check. */
export function holeNeedsSource(doc: PmNode, place: Place): boolean {
  return place.kind === "hole" && ASKS_SOURCE.test(doc.textBetween(place.from, place.to, "", ""));
}

/** The work's sources, for the list of the popover. */
export function sourcesOf(doc: PmNode): { id: string; label: string }[] {
  return documentSources({ attrs: { sources: doc.attrs.sources } } as never).map((s) => ({ id: s.id, label: s.label }));
}

/** The most sources of the group "Zadnje korišteni" (prototype text2.js holePop `slice(0, 3)`). */
const MAX_RECENT = 3;

/**
 * ED-CIJELI (r.525, prototype text2.js holePop): "Zadnje korišteni" are the sources cited last on this device, then those
 * cited before the hole (nearest first), up to three; "Svi izvori" are the others. Nothing is invented: a source that is
 * no longer in the work is left out. IDE-R2: the sources already cited in the chapter of the hole stand before both.
 */
export function holeSourceGroups(doc: PmNode, place: Place, recentIds: readonly string[]): {
  chapter: { id: string; label: string }[]; recent: { id: string; label: string }[]; rest: { id: string; label: string }[];
} {
  const all = sourcesOf(doc);
  const chapter = chapterSourceIds(doc, place.from).flatMap((id) => all.filter((s) => s.id === id)).slice(0, MAX_RECENT);
  const near: string[] = [];
  doc.nodesBetween(0, place.from, (node) => {
    if (node.type.name === "citation" && typeof node.attrs.sourceId === "string") near.push(node.attrs.sourceId);
  });
  const ids = [...new Set([...recentIds, ...near.reverse()])];
  const recent = ids.flatMap((id) => all.filter((s) => s.id === id && !chapter.includes(s))).slice(0, MAX_RECENT);
  return { chapter, recent, rest: all.filter((s) => !chapter.includes(s) && !recent.includes(s)) };
}

/** Replaces the hole (or a citation typed as text, prototype text2.js t2Link) with a citation of `sourceId`; false when the text cannot be written or the source is gone. */
export function linkHoleToSource(editor: Editor | null, place: Place, sourceId: string): boolean {
  if (!editor || editor.isDestroyed || !editor.isEditable || (place.kind !== "hole" && place.kind !== "plain")) return false;
  editor.commands.setTextSelection({ from: place.from, to: place.to });
  const range = citationRange(editor.state);
  const tr = range && insertCitation(editor.state, range, sourceId, "");
  if (!tr) return false;
  editor.view.dispatch(tr);
  editor.commands.focus();
  return true;
}

/** "Zapravo treba izvor": writes "[izvor]" in the place of the hole. */
export function askSourceInstead(editor: Editor | null, place: Place): boolean {
  if (!editor || editor.isDestroyed || !editor.isEditable || place.kind !== "hole") return false;
  return editor.chain().command(appChange()).focus().insertContentAt({ from: place.from, to: place.to }, "[izvor]").run();
}
