/**
 * ED-92: "Umetni › Navod / Novi izvor" and the same palette items. Navod opens the source list at the caret (as
 * "@"); Novi izvor opens the quick source dialog of "@ › Dodaj novi izvor…" (prototype `quick`). Both live with
 * the "@" menu (SourcesMention), so a menu elsewhere on the page asks for them.
 */
import type { Editor } from "@tiptap/core";

import { askInPanel, requestPanel } from "@/components/editor/layout-prefs/open-panel";
import { requestCiteAtCaret } from "@/components/editor/triggers/TriggerPopover";

export const NEW_SOURCE_REQUEST = "ductura:source-new";

/** ED-POB-106: a source was added to the work; the list on the sheet marks its place. */
export const SOURCE_PLACED = "ductura:source-placed";

export function announceSource(id: string, target: EventTarget = document): void {
  target.dispatchEvent(new CustomEvent<string>(SOURCE_PLACED, { detail: id }));
}

/**
 * Asks the open work's quick source dialog to open; false when nothing on the page took it.
 * ED-CIJELI (prototype sources2.js scan): `identifier` (a scanned ISBN) fills the quick source's identifier field.
 */
export function requestNewSource(target: EventTarget = document, identifier?: string, prefill?: NewSourcePrefill): boolean {
  return !target.dispatchEvent(new CustomEvent<{ identifier?: string; prefill?: NewSourcePrefill }>(NEW_SOURCE_REQUEST, { cancelable: true, detail: { identifier, prefill } }));
}

/** LM-N4-WEB "Traži izvor": the same dialog with the claim in its search field; false when nothing took it. */
export function requestClaimSource(claim: string, target: EventTarget = document): boolean {
  return !target.dispatchEvent(new CustomEvent<{ claim: string }>(NEW_SOURCE_REQUEST, { cancelable: true, detail: { claim } }));
}

/** ED-CIJELI (r.524, prototype text2.js t2NewSrc): the author and year of a citation typed as text, filled into the new source. */
export type NewSourcePrefill = { author: string; year?: number };

/**
 * Runs Navod or Novi izvor for `editor`. It waits until the menu that asked has closed and given the focus back,
 * then Navod puts the caret after the selection in the focused text (the list at the caret opens only there).
 * A page with no sources menu opens the Literatura panel instead, so the item never does nothing.
 */
export function insertSourceAction(editor: Editor, id: "cite" | "newSource", target: EventTarget = document): void {
  setTimeout(() => {
    if (editor.isDestroyed || !editor.isEditable) return;
    let taken: boolean;
    if (id === "cite") {
      editor.chain().focus().setTextSelection(editor.state.selection.to).run();
      taken = requestCiteAtCaret(editor, target);
    } else taken = requestNewSource(target);
    if (!taken) requestPanel("sources", target);
  }, 0);
}

export const EDIT_SOURCE_REQUEST = "ductura:source-edit";

/** Asks the open Literatura list to open the edit form of a source; false when no list is listening. */
export function requestEditSource(sourceId: string, target: EventTarget = document): boolean {
  return !target.dispatchEvent(new CustomEvent<{ sourceId: string }>(EDIT_SOURCE_REQUEST, { cancelable: true, detail: { sourceId } }));
}

/**
 * ED-CIJELI (C-23, prototype srcEdit "Dopuni"): opens the edit form of a source. The Literatura panel is brought
 * to the front first, and the request is repeated until its list is there.
 */
export function openSourceEdit(sourceId: string, target: EventTarget = document): void {
  askInPanel("sources", () => requestEditSource(sourceId, target), target);
}

export const IMPORT_SOURCES_REQUEST = "ductura:source-import-request";

/** Asks the open Literatura list to open its "Uvezi izvore" dialog (BibTeX, RIS); false when no list is listening. */
export function requestImportSources(target: EventTarget = document): boolean {
  return !target.dispatchEvent(new Event(IMPORT_SOURCES_REQUEST, { cancelable: true }));
}

/** The palette's "Uvoz izvora": brings the Literatura panel to the front, then asks its list. */
export function openImportSources(target: EventTarget = document): void {
  askInPanel("sources", () => requestImportSources(target), target);
}

export const SYNC_SOURCES_REQUEST = "ductura:source-sync-request";

/** Asks the open Literatura list to open "Uskladi literaturu"; false when no list is listening. */
export function requestSyncSources(target: EventTarget = document): boolean {
  return !target.dispatchEvent(new Event(SYNC_SOURCES_REQUEST, { cancelable: true }));
}

/** The palette's "Uskladi literaturu": brings the Literatura panel to the front, then asks its list. */
export function openSyncSources(target: EventTarget = document): void {
  askInPanel("sources", () => requestSyncSources(target), target);
}
