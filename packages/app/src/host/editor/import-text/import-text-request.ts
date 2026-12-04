// ED-CIJELI (C-04, prototype "Uvoz postojećeg teksta", features.js 404-422): the toolbar asks the page to open the
// paste-import dialog with this event; ImportTextHost answers. Same request pattern as the spelling and sources hosts.
export const IMPORT_TEXT_REQUEST = "ductura:editor-import-text-request";

/** Asks the open work to show "Uvoz postojećeg teksta"; false when no host took it. */
export function requestImportText(target: EventTarget = document): boolean {
  return !target.dispatchEvent(new CustomEvent(IMPORT_TEXT_REQUEST, { cancelable: true }));
}
