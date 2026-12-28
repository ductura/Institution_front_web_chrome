// ED-132 (prototype text2.js `t2Bib`, `t2Cont`): a click on a citation linked to a source says how the
// source will stand in the bibliography and offers "Pokaži u literaturi" (opens Literatura and brings
// the entry of that source into view) and "Nastavi pisati". Only the client: the entry is read from
// the work's own sources, nothing is sent or stored.
import type { Node as PmNode } from "@tiptap/pm/model";
import { NodeSelection, type EditorState, type Transaction } from "@tiptap/pm/state";

import { validCitationPage, validCitationVia } from "@/components/editor/citations/citation-document";

import { requestPanel } from "../../../../../../src/components/editor/layout-prefs/open-panel.ts";
import { listedSources } from "../sources-mention/mention-model";
import { LEVEL, type Place } from "./marks-model";
import { marksHr as t } from "./messages.hr";

/** `via` is the "Citirano prema" of the citation (empty when none); `canVia` is false where the work's schema has no such attribute. */
export type CitePick = { readonly place: Place; readonly sourceId: string; readonly entry: string; readonly via: string; readonly canVia: boolean;
  /** The citation's page ("Stranica"), empty when none; the source's author and year, and its full title. */
  readonly locator: string; readonly label: string; readonly title: string };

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
/** Prototype popover title: every author in full ("Autor C, Cvita"; an institution with its acronym) and the year; null when the source has none. */
function fullLabel(source: Record<string, unknown> | undefined): string | null {
  if (!source || !Array.isArray(source.authors)) return null;
  const names = source.authors.map((a: unknown) => {
    const x = (typeof a === "object" && a !== null ? a : {}) as Record<string, unknown>;
    if (x.kind === "person" && typeof x.family === "string" && x.family !== "") return typeof x.given === "string" && x.given !== "" ? `${x.family}, ${x.given}` : x.family;
    if (x.kind === "organization" && typeof x.name === "string" && x.name !== "") return typeof x.acronym === "string" && x.acronym !== "" ? `${x.name} (${x.acronym})` : x.name;
    return "";
  }).filter((n) => n !== "");
  if (names.length === 0) return null;
  const who = names.join("; ");
  return typeof source.year === "number" ? `${who} (${source.year})` : who;
}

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
    const locator = typeof node.attrs.locator === "string" ? node.attrs.locator : "";
    const raw: unknown = doc.attrs.sources;
    const found = Array.isArray(raw) ? raw.find((x) => (x as { id?: unknown } | null)?.id === sourceId) as { title?: unknown; authors?: unknown; year?: unknown } | undefined : undefined;
    const title = typeof found?.title === "string" ? found.title : "";
    const shortLabel = title !== "" && entry.endsWith(`. ${title}`) ? entry.slice(0, entry.length - title.length - 2) : entry;
    const label = fullLabel(found as Record<string, unknown> | undefined) ?? shortLabel;
    return { place: { kind: "cite", level: LEVEL.cite, name: t.actions.citeTitle, from: at, to: at + node.nodeSize }, sourceId, entry, via, canVia: "via" in (node.type.spec.attrs ?? {}), locator, label, title };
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
  let inner = label.replace(/^\(/u, "").replace(/(?:\)|; )$/u, "");
  if (via !== "" && inner.startsWith(`${via}, cit. prema `)) inner = inner.slice(via.length + ", cit. prema ".length);
  return inner === "" ? "izvor" : inner;
}

/** The prototype's citePage: sets or clears the page ("Stranica") of the citation at `pos`; null when it cannot be kept. */
export function setCitationPage(state: EditorState, pos: number, page: string): Transaction | null {
  const node = state.doc.nodeAt(pos);
  const value = page.trim();
  if (!node || node.type.name !== "citation" || !("locator" in (node.type.spec.attrs ?? {})) || !validCitationPage(value)) return null;
  return state.tr.setNodeMarkup(pos, null, { ...node.attrs, locator: value === "" ? null : value });
}

/** ED-POB-96: points the citation at `pos` to another source of the work; its page and "Citirano prema" stay, for the student to check. */
export function setCitationSource(state: EditorState, pos: number, sourceId: string): Transaction | null {
  const node = state.doc.nodeAt(pos);
  if (!node || node.type.name !== "citation" || !listedSources(state.doc.toJSON()).some(({ id }) => id === sourceId)) return null;
  return state.tr.setNodeMarkup(pos, null, { ...node.attrs, sourceId });
}

/** The place of the citation that is selected or right beside the cursor; null for none. */
export function citationAtCursor({ selection }: EditorState): number | null {
  if (selection instanceof NodeSelection) return selection.node.type.name === "citation" ? selection.from : null;
  if (!selection.empty) return null;
  const { nodeBefore, nodeAfter } = selection.$from;
  if (nodeBefore?.type.name === "citation") return selection.from - nodeBefore.nodeSize;
  return nodeAfter?.type.name === "citation" ? selection.from : null;
}

/** The prototype's citeDel: takes the citation at `pos` out of the text. */
export function removeCitation(state: EditorState, pos: number): Transaction | null {
  const node = state.doc.nodeAt(pos);
  if (!node || node.type.name !== "citation") return null;
  return state.tr.delete(pos, pos + node.nodeSize);
}

/** ED-POB-76: the one "Ukloni navod", for the button at the cursor and the palette; false where there is none. */
export function removeCitationAtCursor(editor: { readonly state: EditorState; readonly view: { dispatch(tr: Transaction): void; focus(): void } }): boolean {
  const at = citationAtCursor(editor.state);
  const tr = at === null ? null : removeCitation(editor.state, at);
  if (!tr) return false;
  editor.view.dispatch(tr);
  editor.view.focus();
  return true;
}
